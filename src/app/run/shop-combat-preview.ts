import { EnvelopeSequencer } from "../../domain/envelopes";
import { clamp, len, lerp } from "../../domain/geometry";
import { AIM_TURN_SCALE } from "../../domain/input-scales";
import type { GameAction } from "../../input/game-action";
import { resolveCosmeticStyles } from "../../presentation/cosmetic-styles";
import type { ShopBrowseSelection } from "../../presentation/screens/contracts";
import type { ShardCardView, ShardsView } from "../../presentation/screens/shard-contracts";
import type { Rect } from "../../presentation/ui-contracts";
import type { GameRuntimeDependencies } from "../shell/game-runtime-dependencies";
import { createProductionCombatSimulation } from "../world/detached/combat-simulation";
import { createDetachedFrameClock } from "../world/detached/frame-clock";
import { createProductionReplayWorld } from "../world/detached/world-factory";
import { isDrawableEnemy } from "../world/world-presentation-adapters";
import { createLiveWorldSimulationPresentationAdapter } from "../world/world-simulation-factories";

type Dependencies = Pick<GameRuntimeDependencies, "UI" | "A11Y" | "GFX" | "THEME" | "CONFIG">;
type ShopPreview = NonNullable<ShardsView["preview"]>;
type CombatSlot = "blade" | "trail" | "spark";
type CombatCard = ShardCardView & { readonly slot: CombatSlot };
const FPS = 60;
const LOOP_SECONDS = 1.48;
const PLAY_FRAMES = 76;
const STILL: Record<CombatSlot, number> = { blade: 43, trail: 45, spark: 48 };
const LIGHT = "#f0eee6";
const ACTOR_INK = "#171c1b";

function isCombatCard(card: ShardCardView | undefined): card is CombatCard {
  return card?.slot === "blade" || card?.slot === "trail" || card?.slot === "spark";
}

const cardKey = (card: ShardCardView): string => `${card.slot}:${card.id ?? ""}`;

function scene(d: Dependencies, card: CombatCard, preview: ShopPreview) {
  const loadout = card.id === null ? {} : { [card.slot]: card.id };
  const style = resolveCosmeticStyles(preview.catalog, loadout, d.A11Y.reducedMotion || d.GFX.low);
  const looks = { defaults: style, of: () => style };
  const ground = d.CONFIG.world.groundY;
  const center = d.CONFIG.view.w / 2;
  const theme = { ...d.THEME, dark: false, ink: ACTOR_INK, rim: LIGHT };
  const replay = createProductionReplayWorld({
    runSeed: 84,
    weaponId: "sword",
    enemies: card.slot === "blade" ? [] : [{ id: "flyer", x: center + 135, y: ground - 72 }],
    looks,
    presentation: ({ clock, config, effects, cosmeticRandom }) =>
      createLiveWorldSimulationPresentationAdapter({
        clock,
        effects,
        cosmeticRandom,
        looks,
        ui: d.UI,
        configuration: { config, theme, graphics: d.GFX, accessibility: d.A11Y },
        geometry: { clamp, len, lerp },
      }),
  });
  const state = replay.world.state;
  const currentPlayer = state.player();
  const currentBlade = state.blade();
  const enemy = state.enemies()[0];
  if (!currentPlayer || !currentBlade) throw new Error("Shards combat preview requires a player and Sword");
  const player = currentPlayer;
  const blade = currentBlade;
  player.y = ground - player.hh;
  player.onGround = true;
  if (enemy) {
    enemy.y = ground - enemy.hh - 55;
    enemy.spawnT = 0;
    enemy._noBar = true;
  }
  const { simulationRuntime: simulation, outward } = createProductionCombatSimulation(replay, {
    snapshot: () => null,
  });
  const debt = { ticksOwed: 0 };
  const clock = createDetachedFrameClock({
    transient: replay.transient,
    debt,
    stage: replay.stage,
    stepSeconds: simulation.stepSeconds,
    parrySlowScale: d.CONFIG.juice.parrySlowScale,
    cinemaActive: () => false,
    playgroundSlow: () => false,
  });
  const sequence = new EnvelopeSequencer();
  let frame = 0;

  function step() {
    const tick = simulation.scheduler.tick + 1;
    // Input only: hold the aim overhead, sweep through the Flyer, then let the Sword settle.
    // Blade acceleration, pose, arc, damage, hit-stop and the actual impact are owned by the game.
    const swing = clamp((tick - 20) / 22, 0, 1);
    const recover = clamp((tick - 43) / 32, 0, 1);
    const aim = -0.3 + 0.39 * swing * swing * (3 - 2 * swing) - 0.23 * recover * recover * (3 - 2 * recover);
    const turn = Math.round(aim * AIM_TURN_SCALE);
    const commands = [sequence.command<GameAction>(tick, { type: "aim", turn })];
    if (tick === 1) commands.push(sequence.command<GameAction>(tick, { type: "resume" }));
    simulation.advanceOne(commands);
    outward.length = 0;
  }

  function advanceFrame(target: number) {
    while (frame < target) {
      clock.frame(1 / FPS);
      while (debt.ticksOwed >= 1 - 1e-9) {
        step();
        debt.ticksOwed = Math.max(0, debt.ticksOwed - 1);
      }
      frame++;
    }
  }

  function draw(canvas: CanvasRenderingContext2D, bounds: Rect, thumbnail: boolean) {
    const cropImpact = thumbnail && card.slot === "spark";
    const weapon = card.slot === "blade";
    const width = cropImpact ? 220 : 390;
    const height = weapon ? 155 : cropImpact ? 100 : 282;
    const scale = Math.min(bounds.w / width, bounds.h / height);
    const x = weapon ? (blade.x + blade.tipX) / 2 : center + (cropImpact ? 143 : 73);
    const y = weapon ? (blade.y + blade.tipY) / 2 : ground - (cropImpact ? 77 : 88);
    canvas.save();
    canvas.translate(bounds.x + bounds.w / 2, bounds.y + bounds.h / 2);
    canvas.scale(scale, scale);
    canvas.translate(-x, -y);
    if (!weapon) {
      const visibleWidth = bounds.w / scale;
      canvas.fillStyle = "#dfdfd3";
      canvas.fillRect(x - visibleWidth / 2, ground, visibleWidth, bounds.h / scale);
      canvas.fillStyle = "#a8aa9a";
      canvas.fillRect(x - visibleWidth / 2, ground, visibleWidth, 1);
      for (const foe of state.enemies()) {
        if (isDrawableEnemy(foe)) foe.draw(canvas, player);
      }
      player.draw(canvas);
    }
    blade.draw(canvas, player);
    if (!weapon) replay.effects.draw(canvas);
    canvas.restore();
  }

  return {
    advanceFrame,
    draw,
    dispose: replay.world.dispose,
    freeze: () => {
      while (simulation.scheduler.tick < STILL[card.slot]) step();
    },
  };
}

/** The Shop owns one moving encounter and the stills for the current shelf. */
export function createShopCombatPreview(d: Dependencies) {
  type Scene = ReturnType<typeof scene>;
  const stills = new Map<string, Scene>();
  let moving: { id: string | null; cycle: number; scene: Scene } | undefined;
  let shelf: string | undefined;
  let graphics: string | undefined;

  function clear() {
    moving?.scene.dispose();
    moving = undefined;
    for (const still of stills.values()) still.dispose();
    stills.clear();
    shelf = undefined;
  }

  function prepare(view: ShardsView, selection: ShopBrowseSelection, elapsed: number) {
    const preview = view.preview;
    const loadouts = selection.category === "loadouts";
    const cards = loadouts
      ? view.shelves.flatMap((entry) => entry.cards.filter((card) => card.state === "equipped"))
      : (view.shelves.find(({ slot }) => slot === selection.category)?.cards ?? []);
    const selected = loadouts ? undefined : cards.find(({ id }) => id === selection.item);
    const settings = `${String(d.GFX.low)}:${String(d.A11Y.reducedMotion)}`;
    if (shelf !== selection.category || graphics !== settings) clear();
    if (!preview) return;
    graphics = settings;
    shelf = selection.category;
    for (const card of cards) {
      if (!isCombatCard(card) || stills.has(cardKey(card))) continue;
      const still = scene(d, card, preview);
      still.freeze();
      stills.set(cardKey(card), still);
    }
    if (!isCombatCard(selected) || d.A11Y.reducedMotion || selected.slot === "blade") return;
    const cycle = Math.floor(elapsed / LOOP_SECONDS);
    if (moving?.cycle !== cycle || moving.id !== selected.id) {
      moving?.scene.dispose();
      moving = { id: selected.id, cycle, scene: scene(d, selected, preview) };
    }
    const withinLoop = elapsed - cycle * LOOP_SECONDS;
    moving.scene.advanceFrame(Math.min(PLAY_FRAMES, Math.floor(withinLoop * FPS)));
  }

  return {
    prepare,
    clear,
    draw: (canvas: CanvasRenderingContext2D, card: ShardCardView, bounds: Rect, animated: boolean): void => {
      if (card.slot !== shelf && shelf !== "loadouts") return;
      const current = animated && moving?.id === card.id ? moving.scene : stills.get(cardKey(card));
      current?.draw(canvas, bounds, !animated);
    },
  };
}
