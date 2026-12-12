import type { MultiplayerScreenView, ScreenRenderContext } from "./contracts";
import { page, pageFooter, pageLayout } from "./screen-primitives";

/** The Multiplayer screen: LOCAL (a second controller) beside ONLINE (a room with a friend). */
export function createMultiplayerRenderer(context: ScreenRenderContext) {
  const { ui } = context;

  function columns() {
    const { left, contentWidth } = pageLayout(context);
    const gap = 48;
    const width = (contentWidth - gap) / 2;
    return { localX: left, onlineX: left + width + gap, width };
  }

  function local(view: MultiplayerScreenView, x: number, top: number, width: number): void {
    const { canvas } = context;
    const { joined, joining } = view.local;
    ui.sectionLabel(canvas, "LOCAL", x, top, width);
    ui.textBox(canvas, "Two players on this computer. Player 2 plays on a controller.", x, top + 36, width, {
      size: ui.t.type.body,
      lineHeight: 24,
      alpha: ui.t.alpha.soft,
      maxLines: 2,
    });
    context.enqueue({
      x,
      y: top + 100,
      w: width,
      h: 58,
      label: joined > 0 ? "PLAYER 2 JOINED" : joining ? "PRESS START" : "ADD PLAYER 2",
      sub: joined > 0 ? "SELECT TO REMOVE" : joining ? "ON PLAYER 2'S CONTROLLER" : "JOIN WITH A CONTROLLER",
      glyph: "◇",
      selected: joining || joined > 0,
      action: { type: "setup.coop" },
    });
    context.enqueue({
      x,
      y: top + 174,
      w: width,
      h: 58,
      label: "START LOCAL",
      sub: joined > 0 ? `${String(joined + 1)} PLAYERS` : "ADD PLAYER 2 FIRST",
      hero: true,
      ghost: true,
      enabled: joined > 0,
      action: { type: "setup.start" },
    });
  }

  function online(view: MultiplayerScreenView, x: number, top: number, width: number): void {
    const { canvas } = context;
    ui.sectionLabel(canvas, "ONLINE", x, top, width);
    const room = view.online;
    const body = (text: string, y: number, color?: string): void => {
      if (color) ui.tag(canvas, text, x, y, color, "left", ui.t.type.label);
      else
        ui.textBox(canvas, text, x, y, width, {
          size: ui.t.type.body,
          lineHeight: 24,
          alpha: ui.t.alpha.soft,
          maxLines: 2,
        });
    };
    if (!room) {
      body("Online play is not available in this version of the game.", top + 36);
      return;
    }
    if (room.phase === "idle") {
      body("Play with a friend over the internet. One of you makes a room and sends the code.", top + 36);
      context.enqueue({
        x,
        y: top + 100,
        w: width,
        h: 58,
        label: "CREATE ROOM",
        sub: "GET A CODE TO SEND",
        glyph: "◈",
        action: { type: "multiplayer.host" },
      });
      context.enqueue({
        x,
        y: top + 174,
        w: width,
        h: 58,
        label: "JOIN A ROOM",
        sub: "ENTER YOUR FRIEND'S CODE",
        glyph: "⌁",
        action: { type: "multiplayer.join" },
      });
      if (room.message) body(room.message, top + 262, ui.t.color.danger);
      return;
    }
    // A room exists: its code, the players in it, and what happens next.
    ui.tag(canvas, "ROOM CODE", x, top + 40, ui.t.color.muted, "left", ui.t.type.micro);
    ui.text(canvas, room.code ?? "…", x, top + 78, ui.t.type.h2, "left", ui.t.alpha.full);
    if (room.host)
      context.enqueue({
        x: x + width - 220,
        y: top + 44,
        w: 220,
        h: 44,
        size: ui.t.type.label,
        label: room.copied ? "LINK COPIED" : "COPY INVITE LINK",
        selected: room.copied,
        action: { type: "multiplayer.copy" },
      });
    room.players.forEach((player, index) => {
      const y = top + 112 + index * 66;
      ui.divider(canvas, x, y, width, 0.14);
      ui.text(canvas, player.label, x, y + 28, ui.t.type.label, "left", ui.t.alpha.full);
      ui.tag(
        canvas,
        player.ready ? "READY" : "JOINING…",
        x + width,
        y + 26,
        player.ready ? ui.readable("#2f9e6b") : ui.t.color.muted,
        "right",
        ui.t.type.micro,
      );
      ui.text(
        canvas,
        player.detail ? `${player.weapon} · ${player.detail}` : player.weapon,
        x,
        y + 52,
        ui.t.type.caption,
        "left",
        ui.t.alpha.soft,
      );
    });
    const footY = top + 112 + 2 * 66 + 18;
    if (room.connection) ui.tag(canvas, room.connection, x, footY, ui.t.color.muted, "left", ui.t.type.micro);
    if (room.message)
      ui.tag(
        canvas,
        room.message,
        x,
        footY + 26,
        room.phase === "ready" ? ui.t.color.muted : ui.t.color.accent,
        "left",
        ui.t.type.label,
      );
    const actionY = footY + 48;
    if (room.host)
      context.enqueue({
        x,
        y: actionY,
        w: width - 160,
        h: 58,
        label: "START ONLINE",
        sub: room.phase === "ready" ? "BOTH PLAYERS READY" : "WAITING FOR YOUR FRIEND",
        hero: true,
        ghost: true,
        enabled: room.phase === "ready",
        action: { type: "multiplayer.start" },
      });
    context.enqueue({
      x: x + width - 148,
      y: actionY,
      w: 148,
      h: 58,
      size: ui.t.type.label,
      label: "LEAVE ROOM",
      action: { type: "multiplayer.leave" },
    });
  }

  return function multiplayer(view: MultiplayerScreenView): void {
    const layout = page(context, { title: "MULTIPLAYER", subtitle: view.runSummary });
    const { localX, onlineX, width } = columns();
    const top = layout.bodyTop + 28;
    local(view, localX, top, width);
    online(view, onlineX, top, width);
    // BACK returns to the setup; leaving the screen closes a room that has not started (screen navigation).
    pageFooter(context, { back: { type: "navigate.back" } });
  };
}
