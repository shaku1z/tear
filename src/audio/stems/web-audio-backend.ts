import type { StemAudioBackend, StemVoice } from "./StemCuePlayer";
import type { StemAsset, StemSource } from "./types";

/** Pick the first codec source the browser reports it can play. */
export function pickSource(sources: readonly StemSource[], canPlay: (mime: string) => boolean): StemSource | null {
  for (const source of sources) if (canPlay(source.mime)) return source;
  return sources[0] ?? null;
}

function resolveUrl(baseUrl: string, url: string): string {
  if (/^https?:\/\//u.test(url) || url.startsWith("/")) return url;
  const base = new URL(baseUrl.replace(/\/?$/u, "/"), document.baseURI);
  return new URL(url, base).href;
}

function browserCanPlay(mime: string): boolean {
  if (typeof document === "undefined") return true;
  return document.createElement("audio").canPlayType(mime) !== "";
}

function equalPowerCurve(direction: "in" | "out", from: number): Float32Array {
  const points = 33;
  const curve = new Float32Array(points);
  for (let index = 0; index < points; index += 1) {
    const progress = from + (1 - from) * (index / (points - 1));
    curve[index] = direction === "in" ? Math.sin((Math.PI / 2) * progress) : Math.cos((Math.PI / 2) * progress);
  }
  return curve;
}

/**
 * One decoded stem on a shared intensity bus.
 *
 * Hard seams use one native looping `AudioBufferSourceNode`, keeping the cue
 * sample-aligned. Crossfade and tail-overlap seams use pre-scheduled, equal-power
 * source banks on the same gain bus; that is intentionally reserved for ambient,
 * vocal, and tail material whose continuous decay matters more than hard-grid
 * transients. Intensity is always a gain ramp, never a stop or re-seek.
 */
class WebAudioStemVoice implements StemVoice {
  readonly #gain: GainNode;
  readonly #panner: StereoPannerNode;
  #section: { source: AudioBufferSourceNode; gain: GainNode } | undefined;
  #hardSource: AudioBufferSourceNode | null = null;
  readonly #segments = new Set<{
    readonly source: AudioBufferSourceNode;
    readonly gain: GainNode;
  }>();
  #loopStart = 0;
  #loopEnd = 0;
  #seamMode: "hard" | "crossfade" | "tail-overlap" = "hard";
  #crossfadeSeconds = 0;
  #nextSegmentAt = 0;
  #scheduler: ReturnType<typeof globalThis.setInterval> | null = null;
  #disposed = false;

  constructor(
    readonly id: string,
    private readonly context: AudioContext,
    private readonly buffer: AudioBuffer,
    output: AudioNode,
    pan = 0,
  ) {
    this.#gain = context.createGain();
    this.#panner = context.createStereoPanner();
    this.#gain.gain.value = 0;
    this.#panner.pan.value = pan;
    this.#gain.connect(this.#panner);
    this.#panner.connect(output);
  }

  configureLoop(
    loopStartSeconds: number,
    loopEndSeconds: number,
    options?: {
      readonly mode: "hard" | "crossfade" | "tail-overlap";
      readonly crossfadeSeconds?: number;
    },
  ): void {
    this.#loopStart = loopStartSeconds;
    this.#loopEnd = Math.min(loopEndSeconds, this.buffer.duration);
    this.#seamMode = options?.mode ?? "hard";
    const duration = Math.max(0, this.#loopEnd - this.#loopStart);
    this.#crossfadeSeconds = Math.min(Math.max(0, options?.crossfadeSeconds ?? 0), duration * 0.49);
  }

  #usesScheduledSeam(): boolean {
    return (this.#seamMode === "crossfade" || this.#seamMode === "tail-overlap") && this.#crossfadeSeconds >= 0.005;
  }

  #scheduleSegment(atTime: number, offsetSeconds: number, durationSeconds: number, fadeIn: boolean): void {
    const start = Math.max(atTime, this.context.currentTime);
    const end = atTime + durationSeconds;
    if (start >= end) return;

    const source = this.context.createBufferSource();
    const segmentGain = this.context.createGain();
    const fade = Math.min(this.#crossfadeSeconds, durationSeconds / 2);
    const fadeInEnd = atTime + fade;
    const fadeOutStart = Math.max(fadeInEnd, end - fade);
    source.buffer = this.buffer;
    source.connect(segmentGain);
    segmentGain.connect(this.#gain);
    segmentGain.gain.value = 1;
    if (fadeIn && start < fadeInEnd) {
      const remaining = fadeInEnd - start;
      segmentGain.gain.setValueCurveAtTime(equalPowerCurve("in", (start - atTime) / fade), start, remaining);
    }
    const fadeOutAt = Math.max(start, fadeOutStart);
    if (fadeOutAt < end) {
      const from = (fadeOutAt - fadeOutStart) / (end - fadeOutStart);
      segmentGain.gain.setValueCurveAtTime(equalPowerCurve("out", from), fadeOutAt, end - fadeOutAt);
    }
    const segment = { source, gain: segmentGain };
    this.#segments.add(segment);
    source.onended = () => {
      this.#segments.delete(segment);
      try {
        source.disconnect();
        segmentGain.disconnect();
      } catch {
        /* nodes may already be disconnected during disposal */
      }
    };
    source.start(start, offsetSeconds + (start - atTime), end - start);
  }

  #scheduleAhead(): void {
    if (this.#disposed || !this.#usesScheduledSeam()) return;
    const loopDuration = this.#loopEnd - this.#loopStart;
    const interval = loopDuration - this.#crossfadeSeconds;
    if (loopDuration <= 0 || interval <= 0) return;
    const now = this.context.currentTime;
    // If the timer fell behind, keep the original loop grid and skip segments whose audio has already ended.
    const expired = Math.max(0, Math.floor((now - loopDuration - this.#nextSegmentAt) / interval) + 1);
    this.#nextSegmentAt += expired * interval;
    const horizon = now + 12;
    while (this.#nextSegmentAt < horizon) {
      this.#scheduleSegment(this.#nextSegmentAt, this.#loopStart, loopDuration, true);
      this.#nextSegmentAt += interval;
    }
  }

  // One native loop per layer keeps every bar aligned. Taper the outgoing
  // phrase into the new attack without shortening the transport period.
  startSection(atTime: number, offsetSeconds: number): void {
    const previous = this.#section;
    const source = this.context.createBufferSource();
    source.buffer = this.buffer;
    source.loop = true;
    source.loopStart = this.#loopStart;
    source.loopEnd = this.#loopEnd;
    const gain = this.context.createGain();
    source.connect(gain);
    gain.connect(this.#gain);
    if (previous) {
      const fade = Math.min(0.03, this.#crossfadeSeconds || 0.004);
      previous.gain.gain.setValueAtTime(1, atTime);
      previous.gain.gain.linearRampToValueAtTime(0, atTime + fade);
      previous.source.stop(atTime + fade);
      gain.gain.setValueAtTime(0, atTime);
      gain.gain.linearRampToValueAtTime(1, atTime + fade);
    }
    const segment = { source, gain };
    this.#segments.add(segment);
    this.#section = segment;
    source.onended = () => {
      this.#segments.delete(segment);
      source.disconnect();
      gain.disconnect();
    };
    source.start(atTime, offsetSeconds);
  }

  start(atTime: number, offsetSeconds: number): void {
    this.#disposed = false;
    if (!this.#usesScheduledSeam()) {
      const source = this.context.createBufferSource();
      source.buffer = this.buffer;
      source.loop = true;
      source.loopStart = this.#loopStart;
      source.loopEnd = this.#loopEnd || this.buffer.duration;
      source.connect(this.#gain);
      source.start(atTime, offsetSeconds);
      this.#hardSource = source;
      return;
    }

    const initialOffset = Math.min(Math.max(offsetSeconds, 0), this.#loopEnd);
    const initialDuration = Math.max(0.005, this.#loopEnd - initialOffset);
    this.#scheduleSegment(atTime, initialOffset, initialDuration, false);
    this.#nextSegmentAt = atTime + initialDuration - this.#crossfadeSeconds;
    this.#scheduleAhead();
    this.#scheduler = globalThis.setInterval(() => {
      this.#scheduleAhead();
    }, 2_000);
  }

  rampGain(target: number, atTime: number, rampSeconds: number): void {
    const g = this.#gain.gain;
    g.cancelScheduledValues(atTime);
    g.setValueAtTime(g.value, atTime);
    g.linearRampToValueAtTime(target, atTime + Math.max(0.005, rampSeconds));
  }

  setGain(value: number): void {
    this.#gain.gain.value = value;
  }

  stop(atTime?: number): void {
    this.#section = undefined;
    if (this.#scheduler !== null) globalThis.clearInterval(this.#scheduler);
    this.#scheduler = null;
    try {
      this.#hardSource?.stop(atTime);
    } catch {
      /* already stopped */
    }
    for (const segment of this.#segments)
      try {
        segment.source.stop(atTime);
      } catch {
        /* already stopped */
      }
  }

  dispose(): void {
    this.#disposed = true;
    this.stop();
    this.#hardSource?.disconnect();
    for (const segment of this.#segments) {
      segment.source.disconnect();
      segment.gain.disconnect();
    }
    this.#segments.clear();
    this.#gain.disconnect();
    this.#panner.disconnect();
    this.#hardSource = null;
  }
}

/** Stem bytes fetched ahead of playback, by URL. The first voice that needs them takes them. */
const warmed = new Map<string, Promise<ArrayBuffer>>();

function fetchStemBytes(url: string, id: string, init?: RequestInit): Promise<ArrayBuffer> {
  return fetch(url, init).then((response) => {
    if (!response.ok) throw new Error(`Stem ${id} failed to load: ${String(response.status)}`);
    return response.arrayBuffer();
  });
}

/**
 * Fetch one stem's bytes now, at low priority, without an AudioContext (so before the
 * player's first input). Decoding waits for the voice that uses them.
 */
export function warmStem(baseUrl: string, asset: StemAsset, canPlay: (mime: string) => boolean = browserCanPlay): void {
  const source = pickSource(asset.sources, canPlay);
  if (!source) return;
  const url = resolveUrl(baseUrl, source.url);
  if (warmed.has(url)) return;
  const pending = fetchStemBytes(url, asset.id, { priority: "low" });
  pending.catch(() => {
    warmed.delete(url);
  });
  warmed.set(url, pending);
  // Bytes nobody takes are let go: music turned off, or another cue played first.
  setTimeout(() => {
    if (warmed.get(url) === pending) warmed.delete(url);
  }, WARM_HOLD_MS);
}

/** How long warmed bytes wait for the voice that plays them. */
export const WARM_HOLD_MS = 120_000;

/** Let go of every warmed copy no voice has taken; called once the first cue has loaded. */
export function dropWarmedStems(): void {
  warmed.clear();
}

/** Warmed copies still held (for tests). */
export function warmedStemCount(): number {
  return warmed.size;
}

/** `StemAudioBackend` on the game's shared AudioContext — no Tone, no 2nd context. */
export class WebAudioStemBackend implements StemAudioBackend {
  readonly #canPlay: (mime: string) => boolean;

  constructor(
    private readonly context: AudioContext,
    private readonly output: AudioNode,
    private readonly baseUrl: string,
    canPlay: (mime: string) => boolean = browserCanPlay,
  ) {
    this.#canPlay = canPlay;
  }

  now(): number {
    return this.context.currentTime;
  }

  async createVoice(asset: StemAsset): Promise<StemVoice> {
    const source = pickSource(asset.sources, this.#canPlay);
    if (!source) throw new Error(`Stem ${asset.id} has no playable source.`);
    const url = resolveUrl(this.baseUrl, source.url);
    const early = warmed.get(url);
    warmed.delete(url);
    const bytes = await (early ? early.catch(() => fetchStemBytes(url, asset.id)) : fetchStemBytes(url, asset.id));
    const buffer = await this.context.decodeAudioData(bytes);
    return new WebAudioStemVoice(asset.id, this.context, buffer, this.output, asset.pan ?? 0);
  }
}
