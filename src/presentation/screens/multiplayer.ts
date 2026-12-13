import { SCREEN_CATALOG } from "../../domain/screen-catalog";
import { drawBannerBand, drawProfileName } from "../cosmetic-banner";
import { PLAYER_SEAT_COLORS } from "../entities/player-renderer";
import { floatingSheetRect } from "../shop-layout";
import type { Rect } from "../ui-contracts";
import type { MultiplayerPlayerView, MultiplayerScreenView, OnlineRoomView, ScreenRenderContext } from "./contracts";
import { browseSurface } from "./screen-primitives";

const SHEET = SCREEN_CATALOG.multiplayer.floatingSheet ?? { width: 1120, height: 600 };
const INSET = 38;
const GAP = 20;
const READY_GREEN = "#2f9e6b";
const FAIR_GOLD = "#e0a326";

type Sheet = ReturnType<typeof floatingSheetRect>;
type Layout = Readonly<{ sheet: Sheet; left: number; right: number; width: number; bodyTop: number; footerY: number }>;

/**
 * The Multiplayer screen, laid out like the Shop on its floating sheet: a left-aligned title with a status at the
 * right, then either the choice (LOCAL beside ONLINE) or, once a room exists, the room itself (ONLINE CO-OP): its
 * invite code, one card per player with their weapon, ranks and readiness, the run and the connection.
 */
export function createMultiplayerRenderer(context: ScreenRenderContext) {
  const { ui } = context;

  function layout(): Layout {
    const sheet = floatingSheetRect(SHEET, context.width, context.height);
    const left = sheet.x + INSET;
    return {
      sheet,
      left,
      right: sheet.x + sheet.w - INSET,
      width: sheet.w - INSET * 2,
      bodyTop: sheet.y + 94,
      footerY: sheet.y + sheet.h - 18 - ui.t.metric.btnH,
    };
  }

  /** The Shop's header: the title at the left, a status at the right, a rule under both. */
  function header(frame: Layout, title: string, status: () => void): void {
    const { canvas } = context;
    ui.tag(canvas, title, frame.left, frame.sheet.y + 56, ui.ink, "left", ui.t.type.h1);
    status();
    ui.divider(canvas, frame.left, frame.bodyTop - ui.t.space.sm, frame.width);
  }

  // ---- the choice ----------------------------------------------------------------------------------------------

  /** Two panes side by side: one screen shared by two players. */
  function localIcon(cx: number, cy: number, color: string): void {
    const { canvas } = context;
    canvas.save();
    canvas.strokeStyle = color;
    canvas.fillStyle = color;
    canvas.lineWidth = 3;
    canvas.strokeRect(cx - 40, cy - 26, 80, 46);
    canvas.beginPath();
    canvas.moveTo(cx, cy - 26);
    canvas.lineTo(cx, cy + 20);
    canvas.moveTo(cx - 22, cy + 28);
    canvas.lineTo(cx + 22, cy + 28);
    canvas.stroke();
    canvas.fillRect(cx - 30, cy - 17, 20, 28);
    canvas.globalAlpha = 0.45;
    canvas.fillRect(cx + 10, cy - 17, 20, 28);
    canvas.restore();
  }

  /** Two screens joined by a dashed line: two devices in one room. */
  function onlineIcon(cx: number, cy: number, color: string): void {
    const { canvas } = context;
    canvas.save();
    canvas.strokeStyle = color;
    canvas.lineWidth = 3;
    for (const x of [cx - 46, cx + 14]) {
      canvas.strokeRect(x, cy - 24, 32, 26);
      canvas.beginPath();
      canvas.moveTo(x + 16, cy + 2);
      canvas.lineTo(x + 16, cy + 12);
      canvas.stroke();
    }
    canvas.setLineDash([4, 4]);
    canvas.lineWidth = 2;
    canvas.beginPath();
    canvas.moveTo(cx - 14, cy - 11);
    canvas.lineTo(cx + 14, cy - 11);
    canvas.moveTo(cx - 44, cy + 20);
    canvas.lineTo(cx - 16, cy + 20);
    canvas.moveTo(cx + 16, cy + 20);
    canvas.lineTo(cx + 44, cy + 20);
    canvas.stroke();
    canvas.restore();
  }

  /** One way to play: its strip, icon, name, kind and a line about it. Returns where its buttons go. */
  function choiceCard(
    rect: Rect,
    color: string,
    icon: (cx: number, cy: number, color: string) => void,
    name: string,
    kind: string,
    about: string,
  ): Readonly<{ x: number; w: number; firstY: number; secondY: number; noteY: number }> {
    const { canvas } = context;
    const ink = ui.readable(color);
    const cx = rect.x + rect.w / 2;
    browseSurface(context, rect, color, false, 0.05);
    ui.accentStrip(canvas, rect.x, rect.y, rect.w, ink, 4);
    icon(cx, rect.y + 70, ink);
    ui.tag(canvas, name, cx, rect.y + 142, ui.ink, "center", ui.t.type.h2);
    ui.tag(canvas, kind, cx, rect.y + 166, ink, "center", ui.t.type.micro);
    // A centred text box is placed by its centre.
    ui.textBox(canvas, about, cx, rect.y + 200, rect.w - 64, {
      size: ui.t.type.caption,
      align: "center",
      alpha: ui.t.alpha.soft,
      maxLines: 2,
    });
    const buttonH = 48;
    const secondY = rect.y + rect.h - 24 - buttonH;
    return { x: rect.x + 24, w: rect.w - 48, firstY: secondY - 12 - buttonH, secondY, noteY: rect.y + 248 };
  }

  function choice(view: MultiplayerScreenView, frame: Layout): void {
    const { canvas } = context;
    header(frame, "MULTIPLAYER", () => {
      ui.tag(canvas, view.runSummary, frame.right, frame.sheet.y + 52, ui.t.color.muted, "right", ui.t.type.caption);
    });
    const top = frame.bodyTop + 8;
    const h = frame.footerY - 20 - top;
    const w = (frame.width - GAP) / 2;
    const buttonH = 48;

    const { joined, joining } = view.local;
    const local = choiceCard(
      { x: frame.left, y: top, w, h },
      ui.t.color.muted,
      localIcon,
      "LOCAL",
      "SAME DEVICE",
      "Two players on this computer: keyboard and a controller, or two controllers.",
    );
    context.enqueue({
      x: local.x,
      y: local.firstY,
      w: local.w,
      h: buttonH,
      size: ui.t.type.label,
      label: joined > 0 ? "PLAYER 2 JOINED · REMOVE" : joining ? "PRESS START ON PLAYER 2'S PAD" : "ADD PLAYER 2",
      selected: joining || joined > 0,
      action: { type: "setup.coop" },
    });
    context.enqueue({
      x: local.x,
      y: local.secondY,
      w: local.w,
      h: buttonH,
      size: ui.t.type.label,
      label: joined > 0 ? `START ${view.mode}  ›` : "ADD PLAYER 2 FIRST",
      hero: joined > 0,
      enabled: joined > 0,
      action: { type: "setup.start" },
    });

    const room = view.online;
    const online = choiceCard(
      { x: frame.left + w + GAP, y: top, w, h },
      ui.t.color.accent,
      onlineIcon,
      "ONLINE",
      "SEPARATE DEVICES",
      room ? "Invite a friend to a private room." : "Online play is not available in this version of the game.",
    );
    if (room) {
      context.enqueue({
        x: online.x,
        y: online.firstY,
        w: online.w,
        h: buttonH,
        size: ui.t.type.label,
        label: "CREATE ROOM",
        hero: true,
        action: { type: "multiplayer.host" },
      });
      context.enqueue({
        x: online.x,
        y: online.secondY,
        w: online.w,
        h: buttonH,
        size: ui.t.type.label,
        label: "JOIN ROOM",
        action: { type: "multiplayer.join" },
      });
      if (room.message)
        ui.textBox(canvas, room.message, online.x + online.w / 2, online.noteY, online.w, {
          size: ui.t.type.caption,
          align: "center",
          color: ui.readable(ui.t.color.danger),
          maxLines: 2,
        });
    }
    const backW = ui.t.metric.backW;
    context.enqueue({
      x: context.width / 2 - backW / 2,
      y: frame.footerY,
      w: backW,
      h: ui.t.metric.btnH,
      label: "‹  BACK",
      action: { type: "navigate.back" },
    });
  }

  // ---- the room ------------------------------------------------------------------------------------------------

  /** Where the room is, as the header's status: a dot and a word. */
  function roomStatus(room: OnlineRoomView, frame: Layout): void {
    const { canvas } = context;
    const [label, color] =
      room.phase === "ready"
        ? ["CONNECTED", ui.readable(READY_GREEN)]
        : room.phase === "waiting"
          ? [room.host ? "WAITING FOR YOUR FRIEND" : "JOINING", ui.readable(ui.t.color.accent)]
          : ["OPENING THE ROOM", ui.t.color.muted];
    ui.tag(canvas, "PRIVATE ROOM", frame.right, frame.sheet.y + 38, ui.t.color.muted, "right", ui.t.type.micro);
    canvas.font = ui.font(ui.t.type.label, true);
    const labelWidth = canvas.measureText(label).width;
    ui.tag(canvas, label, frame.right, frame.sheet.y + 62, color, "right", ui.t.type.label);
    canvas.save();
    canvas.fillStyle = color;
    canvas.beginPath();
    canvas.arc(frame.right - labelWidth - 12, frame.sheet.y + 57, 5, 0, Math.PI * 2);
    canvas.fill();
    canvas.restore();
  }

  /**
   * The room code, and two ways to pass it on: the link, which opens the room in the friend's game, and the code,
   * to read out or type on another device (JOIN ROOM takes either).
   */
  function inviteRow(room: OnlineRoomView, frame: Layout, y: number): number {
    const { canvas } = context;
    const h = 60;
    browseSurface(context, { x: frame.left, y, w: frame.width, h }, ui.t.color.muted, false, 0.07);
    ui.tag(canvas, "INVITE CODE", frame.left + 18, y + 22, ui.t.color.muted, "left", ui.t.type.micro);
    ui.tag(canvas, room.code ?? "…", frame.left + 18, y + 48, ui.ink, "left", ui.t.type.h2);
    const copies = [
      { what: "code", w: 170, label: "COPY CODE", done: "✓ CODE COPIED" },
      { what: "link", w: 230, label: "COPY INVITE LINK", done: "✓ LINK COPIED" },
    ] as const;
    let right = frame.right - 12;
    for (const copy of [...copies].reverse()) {
      right -= copy.w;
      context.enqueue({
        x: right,
        y: y + 10,
        w: copy.w,
        h: h - 20,
        size: ui.t.type.label,
        label: room.copied === copy.what ? copy.done : copy.label,
        selected: room.copied === copy.what,
        action: { type: "multiplayer.copy", what: copy.what },
      });
      right -= 10;
    }
    return y + h;
  }

  /** A seat's colour: the first player's is the game's accent, the others' are their in-game seat colours. */
  function seatColor(index: number): string {
    return index === 0 ? ui.t.color.accent : (PLAYER_SEAT_COLORS[(index - 1) % PLAYER_SEAT_COLORS.length] ?? FAIR_GOLD);
  }

  function emptySeat(player: MultiplayerPlayerView, rect: Rect, role: string): void {
    const { canvas } = context;
    const { type } = ui.t;
    ui.card(canvas, rect.x, rect.y, rect.w, rect.h, false, { dashed: true });
    const waiting = player.host ? "CONNECTING TO THE HOST" : "WAITING FOR YOUR FRIEND";
    const hint = player.host ? "The room opens once the host's game answers." : "Send them the invite code or link.";
    const cx = rect.x + rect.w / 2;
    const cy = rect.y + rect.h / 2;
    ui.tag(canvas, role, cx, cy - 30, ui.t.color.muted, "center", type.micro);
    ui.tag(canvas, waiting, cx, cy, ui.ink, "center", type.label);
    ui.textBox(canvas, hint, cx, cy + 28, rect.w - 48, {
      size: type.caption,
      align: "center",
      alpha: ui.t.alpha.soft,
      maxLines: 2,
    });
  }

  function playerCard(player: MultiplayerPlayerView, index: number, rect: Rect): void {
    const { canvas } = context;
    const { type } = ui.t;
    const loadout = player.loadout;
    const role = [player.host ? "HOST" : "GUEST", ...(player.you ? ["YOU"] : [])].join(" · ");
    if (!loadout) {
      emptySeat(player, rect, role);
      return;
    }
    const color = seatColor(index);
    const ink = ui.readable(color);
    browseSurface(context, rect, color, false, 0.05);
    ui.accentStrip(canvas, rect.x, rect.y, rect.w, ink, 4);
    // The wearer's banner under the seat's strip, as the Profile screen draws it.
    if (loadout.banner) drawBannerBand(canvas, loadout.banner, rect.x, rect.y + 4, rect.w, 8);
    const pad = 20;
    const icon = 72;
    const iconRect = { x: rect.x + pad, y: rect.y + pad + 4, w: icon, h: icon };
    browseSurface(context, iconRect, color, true, 0.12);
    ui.tag(canvas, loadout.weaponGlyph, iconRect.x + icon / 2, iconRect.y + icon / 2 + 14, ink, "center", type.h1);
    const textX = iconRect.x + icon + 18;
    const textW = rect.x + rect.w - pad - textX;
    ui.tag(canvas, role, textX, rect.y + 40, ui.t.color.muted, "left", type.micro);
    // Name and title as the Profile screen sets them.
    drawProfileName(context, textX, rect.y + 30, textW, loadout.name, loadout.title);
    const rowsX = rect.x + pad;
    const rowsW = rect.w - pad * 2;
    ui.divider(canvas, rowsX, rect.y + 116, rowsW, 0.14);
    const row = (label: string, value: string, y: number): void => {
      ui.tag(canvas, label, rowsX, y, ui.t.color.muted, "left", type.micro);
      ui.tag(canvas, value, rowsX + rowsW, y, ui.ink, "right", type.caption);
    };
    row("WEAPON", loadout.weapon, rect.y + 144);
    row("PERMANENT RANKS", `${String(loadout.ranks)} / ${String(loadout.totalRanks)}`, rect.y + 170);
    row("COSMETICS", loadout.cosmetics === 0 ? "NONE" : `${String(loadout.cosmetics)} WORN`, rect.y + 196);
    ui.divider(canvas, rowsX, rect.y + 212, rowsW, 0.14);
    const green = ui.readable(READY_GREEN);
    ui.tag(canvas, "✓ LOADOUT SYNCED", rowsX, rect.y + 238, green, "left", type.micro);
    ui.tag(canvas, "READY", rowsX + rowsW, rect.y + 238, green, "right", type.label);
  }

  /** The run the room plays and how well the two games hear each other. */
  function runRow(view: MultiplayerScreenView, room: OnlineRoomView, frame: Layout, y: number): number {
    const { canvas } = context;
    const h = 44;
    browseSurface(context, { x: frame.left, y, w: frame.width, h }, ui.t.color.muted, false, 0.07);
    const baseline = y + 28;
    ui.tag(canvas, view.mode, frame.left + 18, baseline, ui.ink, "left", ui.t.type.label);
    ui.tag(canvas, "DIFFICULTY", frame.left + 180, baseline, ui.t.color.muted, "left", ui.t.type.micro);
    ui.tag(canvas, room.difficulty ?? "SET BY THE HOST", frame.left + 290, baseline, ui.ink, "left", ui.t.type.label);
    const connection = room.connection;
    if (!connection) {
      const pending = room.phase === "ready" ? "" : "CONNECTION MEASURED ONCE YOUR FRIEND JOINS";
      ui.tag(canvas, pending, frame.right - 18, baseline, ui.t.color.muted, "right", ui.t.type.micro);
      return y + h;
    }
    const [quality, bars, color] =
      connection.pingMs <= 80
        ? (["GOOD CONNECTION", 3, READY_GREEN] as const)
        : connection.pingMs <= 160
          ? (["FAIR CONNECTION", 2, FAIR_GOLD] as const)
          : (["SLOW CONNECTION", 1, ui.t.color.danger] as const);
    const text = `${String(connection.pingMs)} MS  ·  ${quality}`;
    ui.tag(canvas, text, frame.right - 18, baseline, ui.readable(color), "right", ui.t.type.label);
    canvas.font = ui.font(ui.t.type.label, true);
    const barsRight = frame.right - 18 - canvas.measureText(text).width - 12;
    canvas.save();
    for (let bar = 0; bar < 3; bar += 1) {
      canvas.fillStyle = bar < bars ? ui.readable(color) : ui.t.color.muted;
      canvas.globalAlpha = bar < bars ? 1 : 0.3;
      const barH = 6 + bar * 5;
      canvas.fillRect(barsRight - (3 - bar) * 7, baseline - barH, 5, barH);
    }
    canvas.restore();
    return y + h;
  }

  function lobby(view: MultiplayerScreenView, room: OnlineRoomView, frame: Layout): void {
    const { canvas } = context;
    header(frame, "ONLINE CO-OP", () => {
      roomStatus(room, frame);
    });
    const inviteBottom = inviteRow(room, frame, frame.bodyTop + 6);
    const cardsTop = inviteBottom + 16;
    const cardH = 256;
    const w = (frame.width - GAP) / 2;
    room.players.forEach((player, index) => {
      playerCard(player, index, { x: frame.left + index * (w + GAP), y: cardsTop, w, h: cardH });
    });
    const runBottom = runRow(view, room, frame, cardsTop + cardH + 16);
    if (room.message)
      ui.textBox(canvas, room.message, frame.left, runBottom + 26, frame.width, {
        size: ui.t.type.caption,
        color: ui.readable(ui.t.color.accent),
        maxLines: 1,
      });
    const btnH = ui.t.metric.btnH;
    context.enqueue({
      x: frame.left,
      y: frame.footerY,
      w: 220,
      h: btnH,
      size: ui.t.type.label,
      label: "LEAVE ROOM",
      action: { type: "multiplayer.leave" },
    });
    const ready = room.phase === "ready" && room.waitingFor === undefined;
    context.enqueue({
      x: frame.right - 380,
      y: frame.footerY,
      w: 380,
      h: btnH,
      label: !room.host
        ? "THE HOST STARTS THE RUN"
        : room.waitingFor === undefined
          ? `START ${view.mode}  ›`
          : `WAITING FOR ${room.waitingFor}`,
      size: room.host ? ui.t.type.lead : ui.t.type.label,
      hero: room.host && ready,
      enabled: room.host && ready,
      action: { type: "multiplayer.start" },
    });
  }

  return function multiplayer(view: MultiplayerScreenView): void {
    const frame = layout();
    const room = view.online;
    if (room && room.phase !== "idle") lobby(view, room, frame);
    else choice(view, frame);
  };
}
