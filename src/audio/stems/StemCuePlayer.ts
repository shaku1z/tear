import { loopSeconds, planTierGains, secondsPerBar } from "./tier";
import type { LoopMode, StemAsset, StemCueManifest, StemMixPreset, Tier } from "./types";
import { assertValidStemCue } from "./validate";

/**
 * Audio-backend abstraction for one decoded stem. A concrete implementation
 * (e.g. a Tone.Player wrapper) is injected, so this package carries no Web Audio
 * dependency and the scheduling logic is unit-testable with a mock.
 *
 * Contract: `start` schedules looped playback of `[loopStartSeconds,
 * loopEndSeconds]` beginning at absolute context time `atTime`, reading from the
 * buffer at `offsetSeconds`. The voice keeps running regardless of gain;
 * intensity is expressed only through `rampGain`.
 */
export interface StemVoice {
  readonly id: string;
  configureLoop(
    loopStartSeconds: number,
    loopEndSeconds: number,
    options?: {
      readonly mode: LoopMode;
      readonly crossfadeSeconds?: number;
    },
  ): void;
  start(atTime: number, offsetSeconds: number): void;
  /** Schedule a source change on the existing gain bus, reusing the decoded buffer. */
  startSection?(atTime: number, offsetSeconds: number): void;
  rampGain(target: number, atTime: number, rampSeconds: number): void;
  setGain(value: number): void;
  stop(atTime?: number): void;
  dispose(): void;
}

export interface StemAudioBackend {
  /** Current audio-context time in seconds. */
  now(): number;
  /** Create a voice for a decoded stem asset. */
  createVoice(asset: StemAsset): Promise<StemVoice>;
}

export interface StartOptions {
  /** Where the first sound lands relative to `now()`. Default 0.15 s of lead. */
  readonly leadSeconds?: number;
  /** Begin from the one-shot intro region, then fall into the loop. */
  readonly fromIntro?: boolean;
}

export interface SetTierOptions {
  /** Ramp length for the gain change; defaults to one bar. */
  readonly transitionBars?: number;
}

export interface LoadOptions {
  /**
   * Stems to wait for before `load` resolves (default: all). Every stem is
   * requested at once; the others join in phase as they arrive, so the stems
   * the current tier plays can start sooner.
   */
  readonly first?: readonly string[];
}

/**
 * Plays one adaptive stem cue. Stems share the loop boundary and start at one
 * scheduled time (a late stem joins at the matching loop position), so they stay
 * phase-aligned. Tier changes ramp bus gains; nothing is stopped or re-seeked.
 */
export class StemCuePlayer {
  #cue: StemCueManifest | null = null;
  #backend: StemAudioBackend | null = null;
  #voices = new Map<string, StemVoice>();
  #tier: Tier = 0;
  #preset: StemMixPreset | undefined;
  #started = false;
  #generation = 0;
  #startAt = 0;
  #startOffset = 0;
  #sectionTimer: ReturnType<typeof globalThis.setInterval> | undefined;
  #sectionIndex = 0;
  #cycleAt = 0;
  #repeated = false;
  #rest: Promise<void> = Promise.resolve();

  /** Set the player's mix preset (applies from the next start or tier change). */
  setMixPreset(preset: StemMixPreset | undefined): void {
    this.#preset = preset;
  }

  async load(cue: StemCueManifest, backend: StemAudioBackend, options: LoadOptions = {}): Promise<void> {
    assertValidStemCue(cue);
    this.unload();
    this.#cue = cue;
    this.#backend = backend;
    const generation = ++this.#generation;
    const first = new Set(options.first ?? cue.stems.map((asset) => asset.id));
    // The `first` stems are requested alone, so they do not share a slow connection with
    // layers nobody can hear yet; the rest are requested the moment those have arrived.
    const join = async (asset: StemAsset): Promise<void> => {
      const ready = await backend.createVoice(asset);
      if (generation !== this.#generation) {
        ready.dispose();
        return;
      }
      this.#voices.set(asset.id, ready);
      if (this.#started) this.#joinLate(asset.id, ready);
    };
    await Promise.all(cue.stems.filter((asset) => first.has(asset.id)).map(join));
    if (generation !== this.#generation) return;
    this.#rest = Promise.all(
      cue.stems
        .filter((asset) => !first.has(asset.id))
        .map((asset) =>
          join(asset).catch((error: unknown) => {
            console.warn(`stem ${asset.id} unavailable; it stays silent`, error);
          }),
        ),
    ).then(() => undefined);
  }

  /** Resolves once every stem of the loaded cue has arrived (or failed). */
  get allLoaded(): Promise<void> {
    return this.#rest;
  }

  #configure(id: string, voice: StemVoice): void {
    const cue = this.#cue;
    if (!cue) return;
    const { startSeconds, endSeconds } = loopSeconds(cue);
    const asset = cue.stems.find((candidate) => candidate.id === id);
    const crossfadeFrames = asset?.crossfadeFrames ?? cue.loop.crossfadeFrames;
    voice.configureLoop(startSeconds, endSeconds, {
      mode: asset?.seamMode ?? cue.loop.mode,
      ...(crossfadeFrames === undefined ? {} : { crossfadeSeconds: crossfadeFrames / cue.sourceSampleRate }),
    });
  }

  /** A stem that arrives after start enters at the loop position the others are at. */
  #joinLate(id: string, voice: StemVoice): void {
    const cue = this.#cue;
    const backend = this.#backend;
    if (!cue || !backend) return;
    this.#configure(id, voice);
    const gain = planTierGains(cue, this.#tier, this.#preset)[id] ?? 0;
    // During a committed jump, a new voice enters at or after that boundary.
    const at = Math.max(backend.now() + 0.05, this.#startAt);
    const { startSeconds, endSeconds, lengthSeconds } = loopSeconds(cue);
    let position = this.#startOffset + (at - this.#startAt);
    if (position >= endSeconds) position = startSeconds + ((position - startSeconds) % lengthSeconds);
    voice.setGain(0);
    this.#startVoice(voice, at, position);
    voice.rampGain(gain, at, secondsPerBar(cue));
  }

  /** Start every stem at one scheduled time; silent stems begin at gain 0. */
  start(options: StartOptions = {}): void {
    const cue = this.#cue;
    const backend = this.#backend;
    if (!cue || !backend) throw new Error("StemCuePlayer.load must run before start");
    if (this.#started) return;

    const { startSeconds } = loopSeconds(cue);
    const introOffset = options.fromIntro && cue.intro ? cue.intro.startFrame / cue.sourceSampleRate : startSeconds;

    const at = backend.now() + (options.leadSeconds ?? 0.15);
    this.#startAt = at;
    this.#startOffset = introOffset;
    const gains = planTierGains(cue, this.#tier, this.#preset);
    for (const [id, voice] of this.#voices) {
      this.#configure(id, voice);
      // Silent stems still start so their phase matches when they fade in later.
      voice.setGain(gains[id] ?? 0);
      this.#startVoice(voice, at, introOffset);
    }
    this.#started = true;
    if (cue.sections) {
      this.#sectionIndex = 0;
      this.#cycleAt = at - introOffset;
      this.#repeated = false;
      this.#sectionTimer = globalThis.setInterval(() => {
        this.#planExit();
      }, 150);
    }
  }

  #startVoice(voice: StemVoice, at: number, offset: number): void {
    if (this.#cue?.sections && voice.startSection) voice.startSection(at, offset);
    else voice.start(at, offset);
  }

  // Native looping carries every ordinary exit, even if a suspended tab misses
  // a decision. Only a reprise schedules new sources, all on one audio clock.
  #planExit(): void {
    const cue = this.#cue;
    if (!cue?.sections || !this.#backend || !this.#started) return;
    const now = this.#backend.now();
    const duration = cue.loop.endFrame / cue.sourceSampleRate;
    if (now >= this.#cycleAt + duration) {
      this.#cycleAt += Math.floor((now - this.#cycleAt) / duration) * duration;
      this.#sectionIndex = 0;
      this.#repeated = false;
    }
    const section = cue.sections[this.#sectionIndex];
    if (!section) return;
    const exit = this.#cycleAt + section.endFrame / cue.sourceSampleRate;
    if (exit > now + 0.35) return;
    const start = (cue.sections[this.#sectionIndex - 1]?.endFrame ?? 0) / cue.sourceSampleRate;
    if (!this.#repeated && exit > now + 0.03 && this.#tier < (section.repeatBelowTier ?? 0)) {
      for (const voice of this.#voices.values()) voice.startSection?.(exit, start);
      this.#startAt = exit;
      this.#startOffset = start;
      this.#cycleAt = exit - start;
      this.#repeated = true;
      return;
    }
    this.#repeated = false;
    this.#sectionIndex++;
  }

  /** Change intensity by ramping stem gains — never restart or re-seek. */
  setTier(tier: Tier, options: SetTierOptions = {}): void {
    const cue = this.#cue;
    const backend = this.#backend;
    if (!cue || !backend) throw new Error("StemCuePlayer.load must run before setTier");
    this.#tier = tier;
    const gains = planTierGains(cue, tier, this.#preset);
    const rampSeconds = (options.transitionBars ?? 1) * secondsPerBar(cue);
    const at = backend.now();
    for (const [id, voice] of this.#voices) voice.rampGain(gains[id] ?? 0, at, rampSeconds);
  }

  get tier(): Tier {
    return this.#tier;
  }

  stop(atTime?: number): void {
    this.#clearTimer();
    for (const voice of this.#voices.values()) voice.stop(atTime);
    this.#started = false;
  }

  #clearTimer(): void {
    if (this.#sectionTimer !== undefined) globalThis.clearInterval(this.#sectionTimer);
    this.#sectionTimer = undefined;
  }

  unload(): void {
    this.#clearTimer();
    this.#generation += 1;
    for (const voice of this.#voices.values()) voice.dispose();
    this.#voices.clear();
    this.#cue = null;
    this.#backend = null;
    this.#tier = 0;
    this.#started = false;
  }
}
