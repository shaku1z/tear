/**
 * The stage beat: what is written on screen over a live world, as world state.
 *
 * A beat never gates input or the combat step. It is stepped one simulation tick at a time like any world
 * timer, so a saved world, a replay and a detached world show it exactly as live play does. Kinds and their
 * durations are data here; one presentation function draws every kind (plans/active/CINEMATICS_OVERHAUL.md,
 * "One system: the stage beat").
 */

import { isRecord } from "../domain/records";

/**
 * The kinds of beat: how many simulation ticks (120 a second) each holds, and where it is written: under the
 * boss bar (`banner`) or in the stage's upper sky (`sky`).
 */
export const STAGE_BEAT_KINDS = Object.freeze({
  /** A boss phase change, a boss's named move, and the boss arrival. 1.15 s. */
  banner: Object.freeze({ ticks: 138, place: "banner" }),
  /**
   * An Adventure chapter opening over the live arena. 2.4 s, cut short when a player throws; the chapter's first
   * wave waits for it (`chapterHoldsWave`).
   */
  chapter: Object.freeze({ ticks: 288, place: "sky" }),
  /**
   * The Adventure's last card, after the finale's restoration: its reading time, 4 s, cut short when a player
   * throws. The results screen follows it (`FinaleController.step`).
   */
  epilogue: Object.freeze({ ticks: 480, place: "sky" }),
} as const);

export type StageBeatKind = keyof typeof STAGE_BEAT_KINDS;

export interface StageBeat {
  readonly kind: StageBeatKind;
  /** Written in the accent colour before the title: a phase numeral ("III") or a boss's name; null for none. */
  readonly mark: string | null;
  readonly title: string;
  /** An optional short line under the title. */
  readonly line: string | null;
  readonly accent: string;
  /** Ticks shown so far; the beat ends when it reaches `ticks`. */
  readonly age: number;
  readonly ticks: number;
}

export interface BannerBeatRequest {
  readonly title: string;
  readonly accent: string;
  readonly mark?: string | null;
  readonly line?: string | null;
}

/** A new beat of `kind` at age 0. */
function newBeat(kind: StageBeatKind, request: BannerBeatRequest): StageBeat {
  return Object.freeze({
    kind,
    mark: request.mark ?? null,
    title: request.title,
    line: request.line ?? null,
    accent: request.accent,
    age: 0,
    ticks: STAGE_BEAT_KINDS[kind].ticks,
  });
}

/** A new banner beat at age 0. */
export function bannerBeat(request: BannerBeatRequest): StageBeat {
  return newBeat("banner", request);
}

/** What a chapter card is written from: the stage's chapter data and its accent. */
export interface ChapterCardSource {
  readonly accent: string;
  readonly chapter: Readonly<{ number: string | number; title: string; intro: string }>;
}

/** A stage's chapter card: "CHAPTER III", the chapter's title and its one line, in the stage's accent. */
export function chapterBeat(stage: ChapterCardSource): StageBeat {
  return newBeat("chapter", {
    mark: `CHAPTER ${String(stage.chapter.number)}`,
    title: stage.chapter.title,
    line: stage.chapter.intro,
    accent: stage.accent,
  });
}

/** The epilogue card: the Adventure's last words over the restored world, in the accent of the stage it shows. */
export function epilogueBeat(accent: string): StageBeat {
  return newBeat("epilogue", { mark: "AFTER THE DESCENT", title: "THE FIRST MORNING", line: "GO FINISH IT.", accent });
}

/** Whether a beat is written in the stage's upper sky (a chapter or the epilogue card) rather than as a banner. */
export function writtenInTheSky(beat: StageBeat): boolean {
  return STAGE_BEAT_KINDS[beat.kind].place === "sky";
}

/** Whether a chapter card is showing: while it is, its chapter's first wave waits. */
export function chapterHoldsWave(beat: StageBeat | null): boolean {
  return beat?.kind === "chapter";
}

/** The beat one tick later, or null once it has held for its ticks. */
export function stepStageBeat(beat: StageBeat | null): StageBeat | null {
  if (beat === null || beat.age + 1 >= beat.ticks) return null;
  return Object.freeze({ ...beat, age: beat.age + 1 });
}

/** How far through its hold a beat is, 0 at its first tick and 1 at its last. */
export function stageBeatProgress(beat: StageBeat): number {
  return beat.ticks <= 1 ? 1 : Math.min(1, Math.max(0, beat.age / (beat.ticks - 1)));
}

/** The phase numeral a phase-change banner leads with: 1 to 5 as I to V. */
export function phaseNumeral(phase: number): string | null {
  return ["I", "II", "III", "IV", "V"][phase - 1] ?? null;
}

/** A combat feedback event (`BossFxEvent`, the Mirror's queue) as far as it writes a banner. */
export type FeedbackBannerEvent = Readonly<{
  banner?: string | undefined;
  mark?: string | undefined;
  color?: string | undefined;
}>;

/** A batch of feedback events a host drained in one tick, and the colour a banner takes when its event names none. */
export type FeedbackBannerBatch = readonly [events: readonly FeedbackBannerEvent[], accent: string];

/** The banner the last event of these batches writes, in order; null when none writes one. */
export function lastFeedbackBanner(...batches: readonly FeedbackBannerBatch[]): StageBeat | null {
  let last: StageBeat | null = null;
  for (const [events, accent] of batches)
    for (const event of events)
      if (event.banner)
        last = bannerBeat({ title: event.banner, accent: event.color ?? accent, mark: event.mark ?? null });
  return last;
}

/** A boss's arrival banner: its name in its colour, its epithet, and its opening line if it has one. */
export function arrivalBanner(boss: {
  readonly bossName?: string | null;
  readonly epithet?: string | null;
  readonly openingLine?: string | null;
  readonly color?: string;
}): StageBeat | null {
  const name = boss.bossName ?? "";
  if (name.length === 0) return null;
  const epithet = boss.epithet ?? "";
  return bannerBeat({
    mark: epithet.length > 0 ? name : null,
    title: epithet.length > 0 ? epithet : name,
    line: boss.openingLine ?? null,
    accent: boss.color ?? "#ffffff",
  });
}

/** Reads a saved beat back, or throws on anything that is not one. */
export function parseStageBeat(value: unknown): StageBeat | null {
  if (value === null || value === undefined) return null;
  if (!isRecord(value)) throw new TypeError("Invalid stage beat");
  const text = (field: unknown): field is string => typeof field === "string";
  const optional = (field: unknown): field is string | null => field === null || text(field);
  const { kind, mark, title, line, accent, age, ticks } = value;
  if (typeof kind !== "string" || !Object.hasOwn(STAGE_BEAT_KINDS, kind)) throw new TypeError("Invalid stage beat");
  const beatKind = kind as StageBeatKind;
  const hold = STAGE_BEAT_KINDS[beatKind].ticks;
  if (
    !optional(mark) ||
    !text(title) ||
    !optional(line) ||
    !text(accent) ||
    typeof age !== "number" ||
    !Number.isSafeInteger(age) ||
    age < 0 ||
    age >= hold ||
    ticks !== hold
  )
    throw new TypeError("Invalid stage beat");
  return Object.freeze({ kind: beatKind, mark, title, line, accent, age, ticks: hold });
}
