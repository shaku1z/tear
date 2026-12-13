import type { ScreenAction, ScreenControl, ScreenRenderContext, SettingsScreenView } from "./contracts";
import type { ScrollBlock, ScrollView } from "./compact-page";
import { createCompactPage } from "./compact-page";
import { screenFloatingSheet } from "../../domain/screen-catalog";
import { floatingSheetRect } from "../shop-layout";
import { createSheetFrame, type SheetRailEntry } from "./sheet/frame";
import { createSheetMotion } from "./sheet/motion";
import { NEUTRAL_PALETTE } from "./sheet/palette";
import { pill, roundButton, say, toneOf, type Tone } from "./sheet/style";

type SettingsRow = SettingsScreenView["sections"][number]["rows"][number];

/** A glyph for each tab in the rail, as MUSIC's rail has one per page. */
const TAB_GLYPHS: Readonly<Record<string, string>> = {
  general: "⚙",
  controls: "✥",
  audio: "♫",
  video: "▣",
  accessibility: "◐",
  credits: "✦",
};

/** "AUDIO" as a page title: the tab's own name, in title case. */
const titled = (label: string): string => label.charAt(0) + label.slice(1).toLowerCase();

const ROW_H = 60,
  ROW_NOTE_H = 74,
  SECTION_H = 44,
  /** The control column: − value + for a stepper, a pill for the rest. */
  CONTROL_W = 210;

/**
 * SETTINGS on the floating sheet (step 2 of the menu screens redesign): the tabs are the rail, the page
 * names its tab, and each section's rows read label and note on the left with the control on the right
 * (− value + steppers with MUTE beside them, ON / OFF pills, a value pill that cycles). The page owns
 * its scroll extent. Touch layouts keep the page sheet (`settings-rename.ts`).
 */
export function createSettingsSheet(context: ScreenRenderContext) {
  const kit = createCompactPage(context),
    motion = createSheetMotion(),
    { surface, rail, footerBack } = createSheetFrame(context, motion);

  function stepper(row: SettingsRow, right: number, middle: number, tone: Tone, enqueue: (c: ScreenControl) => void) {
    const r = 19,
      enabled = row.enabled !== false;
    roundButton(context, enqueue, tone, {
      cx: right - CONTROL_W + r,
      cy: middle,
      r,
      glyph: "−",
      enabled,
      action: { type: "settings.step", key: row.key, delta: -1 },
    });
    say(context, row.muted === true ? "MUTED" : row.value, right - CONTROL_W / 2, middle + 6, {
      size: 16,
      weight: 700,
      color: row.muted === true ? tone.muted : tone.ink,
      align: "center",
    });
    roundButton(context, enqueue, tone, {
      cx: right - r,
      cy: middle,
      r,
      glyph: "+",
      enabled,
      action: { type: "settings.step", key: row.key, delta: 1 },
    });
    if (row.muteKey !== undefined)
      pill(context, enqueue, tone, {
        x: right - CONTROL_W - 16,
        y: middle - 18,
        h: 36,
        label: row.muted === true ? "MUTED" : "MUTE",
        kind: row.muted === true ? "solid" : "outline",
        size: 13,
        align: "right",
        action: { type: "settings.toggle", key: row.muteKey },
      });
  }

  function control(row: SettingsRow, right: number, middle: number, tone: Tone, enqueue: (c: ScreenControl) => void) {
    if (row.kind === "stepper") {
      stepper(row, right, middle, tone, enqueue);
      return;
    }
    if (row.kind === "info") {
      say(context, row.value, right, middle + 6, { size: 15, weight: 600, color: tone.muted, align: "right" });
      return;
    }
    const on = row.kind === "toggle" && row.on === true;
    const action: ScreenAction =
      row.kind === "toggle" ? { type: "settings.toggle", key: row.key } : { type: "settings.activate", key: row.key };
    pill(context, enqueue, tone, {
      x: right,
      y: middle - 19,
      h: 38,
      label: row.kind === "toggle" ? (on ? "ON" : "OFF") : row.value,
      kind: on ? "solid" : "outline",
      size: 14,
      align: "right",
      enabled: row.enabled !== false,
      action,
    });
  }

  function rowBlock(row: SettingsRow, x: number, right: number, tone: Tone): ScrollBlock {
    const height = row.note ? ROW_NOTE_H : ROW_H,
      // A row with nothing in the control column (a credit) gives its text the full width.
      bare = row.kind === "info" && row.value === "",
      textW = bare ? right - x : right - x - CONTROL_W - (row.muteKey === undefined ? 24 : 120);
    return {
      height,
      draw: (y: number, view: ScrollView) => {
        const middle = y + height / 2;
        say(context, row.label, x, row.note ? middle - 4 : middle + 6, {
          size: 17,
          weight: 600,
          color: tone.ink,
          max: textW,
        });
        if (row.note) say(context, row.note, x, middle + 18, { size: 13, color: tone.muted, max: textW });
        if (!bare)
          control(row, right, middle, tone, (c) => {
            view.enqueue(c);
          });
        const { canvas } = context;
        canvas.save();
        canvas.fillStyle = tone.line;
        canvas.fillRect(x, y + height - 1, right - x, 1);
        canvas.restore();
      },
    };
  }

  function blocks(view: SettingsScreenView, x: number, right: number, tone: Tone): ScrollBlock[] {
    const out: ScrollBlock[] = [];
    for (const section of view.sections) {
      out.push({
        height: SECTION_H,
        draw: (y) => {
          say(context, section.label.toUpperCase(), x, y + SECTION_H - 12, {
            size: 13,
            weight: 700,
            color: tone.muted,
            track: 2,
          });
        },
      });
      for (const row of section.rows) out.push(rowBlock(row, x, right, tone));
    }
    return out;
  }

  return function settings(view: SettingsScreenView): void {
    const facts = screenFloatingSheet("settings") ?? { width: 1437, height: 820 },
      sheet = floatingSheetRect(facts, context.width, context.height),
      { settle, palette } = motion.frame(context, `settings:${view.tab}`, NEUTRAL_PALETTE),
      tone = toneOf(palette);
    surface(sheet, palette, undefined, 20);
    const railBox = { x: sheet.x + 18, y: sheet.y + 18, w: Math.round(sheet.w * 0.187), h: sheet.h - 36 };
    const entries: SheetRailEntry[] = view.tabs.map((tab) => ({
      id: tab.id,
      label: tab.label,
      group: "settings",
      selected: tab.selected === true,
      glyph: TAB_GLYPHS[tab.id] ?? "•",
      action: { type: "settings.selectTab", id: tab.id },
    }));
    rail(railBox, tone, entries, {});
    const x = railBox.x + railBox.w + 40,
      right = sheet.x + sheet.w - 48;
    const { transportY } = footerBack({ type: "navigate.back" }, sheet);
    const { canvas } = context;
    // The page eases in as MUSIC's pages do; its controls sit at their resting places from the first frame.
    canvas.save();
    canvas.globalAlpha = 0.25 + 0.75 * settle;
    canvas.translate(0, (1 - settle) * 18);
    const selected = view.tabs.find((tab) => tab.selected === true);
    say(context, "SETTINGS", x, sheet.y + 46, { size: 13, weight: 700, color: tone.muted, track: 2 });
    say(context, titled(selected?.label ?? "Settings"), x, sheet.y + 96, { size: 40, weight: 700, color: tone.ink });
    let top = sheet.y + 122;
    if (view.tab === "audio") {
      say(
        context,
        "MASTER controls the final mix; MUSIC and SOUND EFFECTS remain independently adjustable.",
        x,
        top + 6,
        {
          size: 14,
          color: tone.muted,
          max: right - x,
        },
      );
      top += 26;
    }
    kit.scroll({ left: x, width: right - x, top: top + 8, bottom: transportY - 12 }, blocks(view, x, right, tone), 0);
    canvas.restore();
    // Enqueued after the rows so keyboard focus starts on the first setting, not on RESET.
    if (view.resettable)
      pill(
        context,
        (c) => {
          context.enqueue(c);
        },
        tone,
        {
          x: right,
          y: sheet.y + 58,
          h: 40,
          label: "RESET DEFAULTS",
          kind: "outline",
          size: 13,
          align: "right",
          action: { type: "settings.reset" },
        },
      );
  };
}
