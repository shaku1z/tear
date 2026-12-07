/**
 * Joining and a second player's input (MULTIPLAYER_PLAN.md step 2, PR 6a): the input buffer keeps one lane per
 * player under one sequencer; a controller joins as player 2 by pressing Start while joining is open, unless it is
 * the controller player 1 is using; a joined controller drives only player 2, and player 1's reader no longer sees
 * it. Co-op is offered for Endless only, and only in engineering builds until each player has their own HUD.
 *
 * PR 6b: outside play a joined controller works the menus beside player 1's (steps and confirm, no back), and the
 * reward screens show the player choosing now, with that player's own upgrades.
 *
 * PR 6c: Co-op is offered to players (release builds), and the pause screen lists every player's abilities.
 */
import { describe, expect, it } from "vitest";

import { CONFIG } from "../../src/config/game-config";
import { createSurfaceAvailability, screenActionSurface } from "../../src/domain/surface-availability";
import { MODE_CATALOG, modeAllowsCoop } from "../../src/gameplay/run/mode-catalog";
import { BOSS_ROSTER } from "../../src/gameplay/run/content-director";
import { createCoopSeats, type SeatPadSettings } from "../../src/input/coop-seats";
import { SemanticInputBuffer } from "../../src/input/semantic-buffer";
import { buildSetupSnapshot } from "../../src/presentation/menu-setup-snapshots";
import {
  createLiveRunScreenAdapters,
  type RunScreenServices,
  type RunScreenState,
} from "../../src/app/run/run-screen-adapters";
import type { PausedScreenView } from "../../src/presentation/screens/contracts";
import { buildHudSnapshot, type HudSnapshotInput } from "../../src/presentation/world/hud-snapshot";

const FRAME = 1 / 60;
const SETTINGS: SeatPadSettings = {
  buttons: { jump: [0], dash: [1, 7], throw: [2, 5, 6], tether: [4] },
  pad: { deadL: 0.22, deadR: 0.22, triggerThreshold: 0.35, tetherMode: "hold", menuRepeat: 0.24 },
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
  const menu: string[] = [];
  const seats = createCoopSeats({
    navigator: { getGamepads: () => pads.map((each) => each.read()) },
    lane: (player) => buffer.lane(player),
    firstPlayerPad: () => firstPlayer,
    settings: () => SETTINGS,
    menu: (action) => void menu.push(action),
    maxPlayers: 2,
  });
  const press = (index: number, button: number): void => {
    pads[index]?.pressed.add(button);
    seats.poll(FRAME, false);
    pads[index]?.pressed.delete(button);
    seats.poll(FRAME, false);
  };
  return { pads, buffer, seats, press, menu };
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
    seats.poll(FRAME, false);
    const sealed = buffer.drain(2);
    expect(sealed.every((envelope) => envelope.player === 1)).toBe(true);
    expect(sealed.map((envelope) => envelope.command.type)).toEqual(["move", "aim", "jump", "weapon"]);
    expect(sealed[0]?.command).toEqual({ type: "move", x: -1000, y: 0 });
    expect(sealed[3]?.command).toEqual({ type: "weapon", intent: "primary", phase: "pressed" });
  });
});

describe("a joined controller in a menu", () => {
  function joinedInMenu() {
    const joined = setup();
    joined.seats.setJoining(true);
    joined.press(1, 9);
    const second = joined.pads[1];
    if (second === undefined) throw new Error("no second controller");
    return { ...joined, second };
  }

  it("steps focus, repeating while held, and confirms with A, without acting in play", () => {
    const { seats, second, buffer, menu } = joinedInMenu();
    second.pressed.add(15);
    for (let frame = 0; frame < 20; frame += 1) seats.poll(FRAME, true);
    second.pressed.delete(15);
    second.axes[1] = -0.9;
    seats.poll(FRAME, true);
    second.axes[1] = 0;
    second.pressed.add(0);
    seats.poll(FRAME, true);
    seats.poll(FRAME, true);
    second.pressed.add(1);
    seats.poll(FRAME, true);
    expect(menu).toEqual(["menu-right", "menu-right", "menu-up", "confirm"]);
    expect(buffer.drain(3).filter((envelope) => envelope.command.type !== "move")).toEqual([]);
  });

  it("lets go of a held tether when play gives way to a menu, and an A held from the menu never jumps", () => {
    const { seats, second, buffer } = joinedInMenu();
    second.pressed.add(4);
    seats.poll(FRAME, false);
    second.pressed.add(0);
    seats.poll(FRAME, true);
    second.pressed.delete(4);
    seats.poll(FRAME, false);
    const commands = buffer.drain(4).map((envelope) => envelope.command);
    expect(commands.filter((command) => command.type === "weapon")).toEqual([
      { type: "weapon", intent: "primary", phase: "pressed" },
      { type: "weapon", intent: "primary", phase: "released" },
    ]);
    expect(commands.some((command) => command.type === "jump")).toBe(false);
  });
});

describe("the HUD in a team", () => {
  const hud = (teammates: HudSnapshotInput["teammates"]) =>
    buildHudSnapshot({
      player: { hp: 50, maxHp: 100, dashCd: 0, shield: 0, maxShield: 0 },
      ...(teammates === undefined ? {} : { teammates }),
      reviveSeconds: 3,
      run: { mode: "endless", wave: 1, score: 0, runTime: 0, mult: 1, comboTimer: 0, spawnQueue: [], owned: {} },
      upgrades: [],
      enemyCount: 0,
      previousLagHp: 1,
      previousMultiplier: 1,
      multiplierPop: 0,
      nowMilliseconds: 0,
      flashScale: 1,
      deltaSeconds: 0,
      stageAccent: "",
      fallbackAccent: "#fff",
      bossColor: "#f00",
      dashCooldown: 1,
      dashColor: "#0ff",
      shieldColor: "#00f",
      trickDecay: 2,
      formatTime: String,
      trickColor: () => "#fff",
      ease: (value) => value,
    }).snapshot;

  it("shows each other player's number, colour, health and weapon, or that they are down and how far the revive is", () => {
    expect(hud(undefined).teammates).toBeUndefined();
    expect(hud([]).teammates).toBeUndefined();
    expect(hud([{ slot: 1, hp: 30, maxHp: 120, weapon: "Hammer" }]).teammates).toEqual([
      { label: "P2", color: "#ffd23f", weapon: "Hammer", hpFraction: 0.25, down: false, reviveFraction: 0 },
    ]);
    expect(hud([{ slot: 1, hp: 0, maxHp: 120, down: true, reviveT: 1.5, weapon: "Hammer" }]).teammates).toEqual([
      { label: "P2", color: "#ffd23f", weapon: "Hammer", hpFraction: 0, down: true, reviveFraction: 0.5 },
    ]);
  });
});

describe("the Co-op entry", () => {
  it("is offered for Endless only", () => {
    expect(MODE_CATALOG.filter((mode) => mode.coop).map((mode) => mode.id)).toEqual(["endless"]);
    expect(modeAllowsCoop("campaign")).toBe(false);
  });

  it("shows on the setup screen in release and engineering builds", () => {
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
    for (const channel of ["release", "engineering"] as const)
      expect(buildSetupSnapshot({ ...input, surfaces: createSurfaceAvailability(channel) }).coop).toEqual({
        joined: 1,
        joining: false,
      });
    expect(screenActionSurface({ type: "setup.coop" })).toBe("feature:coop");
  });
});

describe("the pause screen in a team", () => {
  function pausedAbilities(owned: readonly Readonly<Record<string, number>>[]): readonly string[] {
    const shown: PausedScreenView[] = [];
    const players = owned.map((each) => ({ mods: { owned: each, tier: {} } }));
    const adapters = createLiveRunScreenAdapters(
      {
        run: () => ({ mode: "playground", runTime: 0 }),
        player: () => players[0],
        players: () => players,
      } as unknown as RunScreenState,
      {
        dependencies: {
          UPGRADES: [
            { id: "cut", name: "CUT", desc: "", cat: "edge" },
            { id: "guard", name: "GUARD", desc: "", cat: "edge" },
          ],
        },
        renderers: { paused: (view: PausedScreenView) => void shown.push(view) },
        categories: () => ({}),
        fallbackCategory: () => ({ color: "#fff" }),
        categoryOrder: ["edge"],
        specialColor: "#f0f",
        formatTime: String,
      } as unknown as RunScreenServices,
    );
    adapters.renderPaused();
    return shown[0]?.abilities.map((card) => card.label) ?? [];
  }

  it("lists every player's abilities, each marked with its player, and one player's unmarked", () => {
    expect(pausedAbilities([{ cut: 1 }])).toEqual(["CUT"]);
    expect(pausedAbilities([{ cut: 1 }, { guard: 2, cut: 1 }])).toEqual(["P1 · CUT", "P2 · CUT", "P2 · GUARD"]);
  });
});
