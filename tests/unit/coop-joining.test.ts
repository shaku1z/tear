/**
 * Joining and a second player's input (MULTIPLAYER_PLAN.md step 2, PR 6a): the input buffer keeps one lane per
 * player under one sequencer; a controller joins as player 2 by pressing Start while joining is open, unless it is
 * the controller player 1 is using; a joined controller drives only player 2, and player 1's reader no longer sees
 * it. Co-op is offered for Endless only, and only in engineering builds until each player has their own HUD.
 */
import { describe, expect, it } from "vitest";

import { CONFIG } from "../../src/config/game-config";
import { createSurfaceAvailability, screenActionSurface } from "../../src/domain/surface-availability";
import { MODE_CATALOG, modeAllowsCoop } from "../../src/gameplay/run/mode-catalog";
import { BOSS_ROSTER } from "../../src/gameplay/run/content-director";
import { createCoopSeats, type SeatPadSettings } from "../../src/input/coop-seats";
import { SemanticInputBuffer } from "../../src/input/semantic-buffer";
import { buildSetupSnapshot } from "../../src/presentation/menu-setup-snapshots";

const SETTINGS: SeatPadSettings = {
  buttons: { jump: [0], dash: [1, 7], throw: [2, 5, 6], tether: [4] },
  pad: { deadL: 0.22, deadR: 0.22, triggerThreshold: 0.35, tetherMode: "hold" },
};

/** A controller whose pressed buttons and axes the test sets. */
function pad(index: number) {
  const pressed = new Set<number>();
  const axes = [0, 0, 0, 0];
  const read = (): Gamepad =>
    ({
      index,
      axes,
      buttons: Array.from({ length: 17 }, (_, button) => ({
        pressed: pressed.has(button),
        value: pressed.has(button) ? 1 : 0,
        touched: false,
      })),
    }) as unknown as Gamepad;
  return { pressed, axes, read };
}

function setup(firstPlayer: Readonly<{ index: number; inUse: boolean }> = { index: -1, inUse: false }) {
  const pads = [pad(0), pad(1)];
  const buffer = new SemanticInputBuffer();
  buffer.startRecording();
  const seats = createCoopSeats({
    navigator: { getGamepads: () => pads.map((each) => each.read()) },
    lane: (player) => buffer.lane(player),
    firstPlayerPad: () => firstPlayer,
    settings: () => SETTINGS,
    maxPlayers: 2,
  });
  const press = (index: number, button: number): void => {
    pads[index]?.pressed.add(button);
    seats.poll();
    pads[index]?.pressed.delete(button);
    seats.poll();
  };
  return { pads, buffer, seats, press };
}

describe("the input buffer", () => {
  it("numbers a tick's actions in player order and marks each later player's", () => {
    const buffer = new SemanticInputBuffer();
    buffer.startRecording();
    buffer.lane(1).push({ type: "jump", phase: "pressed" });
    buffer.push({ type: "weapon", intent: "throw", phase: "pressed" });
    buffer.lane(1).setMovement(-1, 0);
    expect(buffer.drain(5)).toEqual([
      { kind: "command", id: 1, tick: 5, command: { type: "weapon", intent: "throw", phase: "pressed" } },
      { kind: "command", id: 2, tick: 5, player: 1, command: { type: "move", x: -1000, y: 0 } },
      { kind: "command", id: 3, tick: 5, player: 1, command: { type: "jump", phase: "pressed" } },
    ]);
  });

  it("drops every player's unsealed presses together, and takes nothing while it is not recording", () => {
    const buffer = new SemanticInputBuffer();
    buffer.lane(1).push({ type: "jump", phase: "pressed" });
    buffer.startRecording();
    expect(buffer.drain(1)).toEqual([]);
    buffer.lane(1).push({ type: "jump", phase: "pressed" });
    buffer.push({ type: "jump", phase: "pressed" });
    buffer.discardPresses();
    expect(buffer.drain(2)).toEqual([]);
  });
});

describe("co-op seats", () => {
  it("join a controller that presses Start while joining is open, once, as player 2", () => {
    const { seats, press } = setup();
    press(1, 9);
    expect(seats.joined()).toEqual([]);
    seats.setJoining(true);
    press(1, 9);
    press(1, 9);
    press(0, 9);
    expect(seats.joined()).toEqual([1]);
  });

  it("never take the controller player 1 is using", () => {
    const { seats, press } = setup({ index: 0, inUse: true });
    seats.setJoining(true);
    press(0, 9);
    expect(seats.joined()).toEqual([]);
    press(1, 9);
    expect(seats.joined()).toEqual([1]);
  });

  it("hide a joined controller from player 1's reader, and give it back when it leaves", () => {
    const { seats, press } = setup();
    seats.setJoining(true);
    press(1, 9);
    expect(seats.navigator.getGamepads().map((gamepad) => gamepad?.index ?? null)).toEqual([0, null]);
    seats.leave();
    expect(seats.navigator.getGamepads().map((gamepad) => gamepad?.index ?? null)).toEqual([0, 1]);
  });

  it("feed a joined controller's play into player 2's lane only, and the Start that joined acts for nobody", () => {
    const { pads, buffer, seats, press } = setup();
    seats.setJoining(true);
    press(1, 9);
    expect(buffer.drain(1)).toEqual([]);
    const second = pads[1];
    if (second === undefined) throw new Error("no second controller");
    second.axes[0] = -0.9;
    second.axes[2] = 0.6;
    second.pressed.add(0);
    second.pressed.add(4);
    seats.poll();
    const sealed = buffer.drain(2);
    expect(sealed.every((envelope) => envelope.player === 1)).toBe(true);
    expect(sealed.map((envelope) => envelope.command.type)).toEqual(["move", "aim", "jump", "weapon"]);
    expect(sealed[0]?.command).toEqual({ type: "move", x: -1000, y: 0 });
    expect(sealed[3]?.command).toEqual({ type: "weapon", intent: "primary", phase: "pressed" });
  });
});

describe("the Co-op entry", () => {
  it("is offered for Endless only", () => {
    expect(MODE_CATALOG.filter((mode) => mode.coop).map((mode) => mode.id)).toEqual(["endless"]);
    expect(modeAllowsCoop("campaign")).toBe(false);
  });

  it("shows on the setup screen in engineering builds only, until each player has their own HUD", () => {
    const input = {
      selectedMode: "endless",
      selectedDifficulty: "normal",
      selectedWeapon: "blade",
      selectedBoss: "shuffle",
      startGlyph: "",
      modes: CONFIG.modes,
      difficulties: [{ id: "normal", label: "Normal", desc: "fair", mods: { score: 1, coin: 1 } }],
      weapons: [{ id: "blade", name: "Blade", blurb: "cut", tags: ["fast"], throwIdentity: "return" }],
      bosses: BOSS_ROSTER,
      coop: { joined: 1, joining: false },
      best: { wave: 0, score: 0 },
      formatTime: String,
    };
    expect(buildSetupSnapshot({ ...input, surfaces: createSurfaceAvailability("release") }).coop).toBeUndefined();
    expect(buildSetupSnapshot({ ...input, surfaces: createSurfaceAvailability("engineering") }).coop).toEqual({
      joined: 1,
      joining: false,
    });
    expect(screenActionSurface({ type: "setup.coop" })).toBe("feature:coop");
  });
});
