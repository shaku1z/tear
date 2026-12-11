import { keyCodes, type KeyboardAction } from "../domain/keyboard-bindings";
import type {
  GamepadSettings,
  BrowserGamepad,
  BrowserGamepadDependencies,
  PadPresetName,
  PadPresets,
} from "./browser-input-contracts";

/** Menu stick deadzone, firmer than gameplay so stick drift never navigates. */
const MENU_DEAD = 0.5;
/** The pad drives keyboard-shaped consumers by holding or pressing an action's first bound key. */
export const keyFor = (action: KeyboardAction): string => keyCodes(action)[0] ?? action;

/** Menu actions a controller steps focus with. */
export type MenuStep = "menu-up" | "menu-down" | "menu-left" | "menu-right";

/**
 * The menu step a controller asks for this frame: the D-pad or left stick, in all four directions. The stick's
 * dominant axis wins, so a diagonal never steps twice; a D-pad diagonal falls back to vertical, the safer default
 * for lists. Every controller that works the menus reads its direction here.
 */
export function menuStep(gamepad: Gamepad, down: (button: number) => boolean): MenuStep | null {
  const ax = gamepad.axes[0] ?? 0,
    ay = gamepad.axes[1] ?? 0;
  const dx = (down(14) ? -1 : 0) + (down(15) ? 1 : 0) + (Math.abs(ax) > MENU_DEAD ? Math.sign(ax) : 0);
  const dy = (down(12) ? -1 : 0) + (down(13) ? 1 : 0) + (Math.abs(ay) > MENU_DEAD ? Math.sign(ay) : 0);
  if (dx === 0 && dy === 0) return null;
  const horiz = Math.abs(ax) > Math.abs(ay) && Math.abs(ax) > MENU_DEAD;
  if (dy !== 0 && !horiz) return dy < 0 ? "menu-up" : "menu-down";
  if (dx !== 0) return dx < 0 ? "menu-left" : "menu-right";
  return dy < 0 ? "menu-up" : "menu-down";
}

type GlyphStyle = Exclude<GamepadSettings["glyphStyle"], "auto">;

interface LegacyPulseActuator {
  pulse(value: number, duration: number): Promise<boolean>;
}

declare global {
  interface Gamepad {
    readonly hapticActuators?: readonly LegacyPulseActuator[];
  }
}

function isPadPresetName(name: string): name is PadPresetName {
  return name === "default" || name === "standard" || name === "tear" || name === "classic" || name === "split";
}

interface BrowserGamepadInternal extends BrowserGamepad {
  _activeT: number;
  _prev: Record<number, boolean | undefined>;
  _navT: number;
  _navKey: string | null;
  _held: Set<string>;
  _resync: boolean;
  _tetherLatched: boolean;
  _tetherWas: boolean;
  _tetherBlocked: boolean;
  _dtDir: number;
  _dtLastDir: number;
  _dtT: number;
  _stickWas: boolean;
  _viewWas: boolean;
  _viewUsed: boolean;
  _release(): void;
  _resetTether(): void;
  _detectDoubleTapDash(gamepad: Gamepad, horizontalAxis: number, dt: number): void;
  _glyphStyle(): GlyphStyle;
  _setHeld(code: string, on: boolean): void;
  _isDown(gamepad: Gamepad, index: number): boolean;
  _edge(gamepad: Gamepad, index: number): boolean;
  _down(gamepad: Gamepad, index: number): boolean;
  _edgeAny(gamepad: Gamepad, buttons: readonly number[]): boolean;
  _downAny(gamepad: Gamepad, buttons: readonly number[]): boolean;
  /** Any button, or the left stick past the menu deadzone: an end screen waits for all of it to let go. */
  _anyMenuInputDown(gamepad: Gamepad): boolean;
  /** The Playground layer on View; true while it holds the D-pad in play. */
  _viewLayer(gamepad: Gamepad, uiMode: boolean): boolean;
  /** Movement keys from the left stick, and from the D-pad unless the View layer holds it. */
  _move(gamepad: Gamepad, ax: number, ay: number, deadL: number, dpad: boolean): void;
}

/**
 * The Playground layer, held on View (button 8): the D-pad and Y press the Playground's shortcut
 * keys from the binding table. No damage stays in the menu: no free button is a natural fit.
 */
const VIEW_LAYER: readonly (readonly [number, KeyboardAction])[] = [
  [12, "heal"],
  [13, "clear-enemies"],
  [14, "spawn-dummy"],
  [15, "repeat-spawn"],
  [3, "toggle-freeze"],
];

// Temporary ESM Gamepad adapter for the classic game shell.
export function createBrowserGamepad(dependencies: BrowserGamepadDependencies): Readonly<{
  PAD: BrowserGamepad;
  PAD_PRESETS: PadPresets;
}> {
  const { config: CONFIG, input: Input, window, navigator, semantic } = dependencies;

  // ------- controller support (HTML5 Gamepad API — no libraries) -------
  // Polled once per frame from the main loop (PAD.poll()). It TRANSLATES the pad
  // into the same Input channels keyboard/mouse/touch use, so the rest of the
  // game never learns controllers exist:
  //   left stick / dpad -> Input.held synthetic key codes (move / drop-through)
  //   A -> jump edge     B / RT -> dash edge     X / RB / LT -> throw (rmb)
  //   right stick -> radial blade aim via Input.stickAim (shared with touch STICK)
  //   Start -> pause edge          menus: dpad/stick nav + A confirm + B back
  //   View -> Playground menu; held: D-pad and Y are the Playground shortcuts (VIEW_LAYER)
  const PAD_CONFIG: GamepadSettings = (CONFIG.pad = {
    dead: 0.22, // radial deadzone, both sticks
    menuRepeat: 0.24, // seconds between held-direction menu steps
    triggerThreshold: 0.35, // L2/R2 count as "pressed" at this analog value (many pads never latch .pressed)
    menuScrollDead: 0.25, // right-stick deadzone before it scrolls a panel
    menuScrollMaxSpeed: 950, // px/sec at full right-stick deflection (curved response)
    activityBias: 0.12, // stick must exceed dead+this to claim UI ownership (drift can't steal it)
    // user-tunable (written by applySettings from the settings object):
    deadL: 0.22, // left-stick (movement) deadzone
    deadR: 0.22, // right-stick (blade) deadzone
    aimSens: 1.0, // controller blade-aim sensitivity multiplier
    tetherMode: "hold", // "hold" | "toggle"
    doubleTapDash: false, // directional double-tap dash (off by default — accessibility)
    doubleTapWindow: 0.25, // seconds between the two taps
    vibration: "medium", // "off" | "low" | "medium" | "high"
    glyphStyle: "auto", // "auto" | "playstation" | "xbox" | "generic"
  });

  // Controller presets (standard Gamepad API indices): 0 Cross/A · 1 Circle/B ·
  // 2 Square/X · 3 Triangle/Y · 4 L1 · 5 R1 · 6 L2 · 7 R2. Each action lists every
  // button assigned to it; an edge on ANY fires the action. This table is the single
  // source of truth for input, diagrams, prompts, and previews.
  const PAD_PRESETS: PadPresets = {
    default: { jump: [0], dash: [1, 7], throw: [2, 5, 6], tether: [4] }, // shipped layout + L1 tether
    standard: { jump: [0, 4], dash: [1, 6], throw: [2, 5], tether: [7] }, // recommended: L shoulders=player, R=blade
    tear: { jump: [4], dash: [6], throw: [5], tether: [7] }, // expert twin-stick: no face-button gameplay
    classic: { jump: [0, 4], dash: [1, 7], throw: [2, 5], tether: [6] }, // face-first + shoulder shortcuts
    split: { jump: [0, 5], dash: [1, 7], throw: [2, 4], tether: [6] }, // blade utility on the left hand
  };

  const PAD: BrowserGamepadInternal = {
    connected: false,
    index: -1,
    toastT: 0, // "CONTROLLER CONNECTED" toast clock (game draws it)
    toastText: "",
    active: false, // a pad input happened recently (hides touch controls)
    _activeT: 0,
    _prev: {}, // button id -> was pressed last frame
    _navT: 0, // menu-nav repeat timer
    _navKey: null,
    _held: new Set(), // synthetic key codes we injected into Input.held
    preset: "default", // active controller preset (key into PAD_PRESETS)
    _resync: false, // snapshot physical buttons without firing edges (post preset-switch)
    _tetherLatched: false,
    _tetherWas: false, // toggle-mode tether state
    _tetherBlocked: false, // lifecycle resets require release before another tether press
    _dtDir: 0,
    _dtLastDir: 0,
    _dtT: 999, // directional double-tap-dash tracking
    _stickWas: false,
    _viewWas: false,
    _viewUsed: false, // a View hold that pressed a shortcut is not a tap

    init() {
      window.addEventListener("gamepadconnected", (e) => {
        // A newly connected controller can join Co-op without taking over the active player's input.
        if (Input.mode === "gamepad" && this.connected && navigator.getGamepads()[this.index]?.connected) return;
        this.index = e.gamepad.index;
        this.connected = true;
        this.toastT = 3;
        this.toastText =
          "CONTROLLER CONNECTED — " + (e.gamepad.id || "gamepad").replace(/\(.*/, "").trim().slice(0, 28).toUpperCase();
      });
      window.addEventListener("gamepaddisconnected", (e) => {
        if (e.gamepad.index === this.index) {
          this.connected = false;
          this.index = -1;
          this.active = false;
          this.toastT = 2.4;
          this.toastText = "CONTROLLER DISCONNECTED";
          this._release();
          this._resetTether(); // never leave the tether stuck on after unplug
          Input.padScrollX = 0;
          Input.padScrollY = 0;
        }
      });
      window.addEventListener("blur", () => {
        this._release();
        this._resetTether();
        this._resync = true;
        this._navT = 0;
        this._navKey = null;
      });
    },

    _release() {
      // drop every synthetic key we injected
      for (const k of this._held) Input.held.delete(k);
      this._held.clear();
      Input.syncSemanticMovement();
      if (this._stickWas) {
        Input.stickAim = null;
        Input.touchAim = false;
        this._stickWas = false;
      }
    },

    _resetTether() {
      Input.setPadTether(false);
      this._tetherLatched = false;
      this._tetherWas = false;
      this._tetherBlocked = true;
    },

    // Switch preset safely: drop synthetic movement, release the held tether (never
    // inherit it into the new map), and flag a resync so a button already held across
    // the switch is not read as a fresh press in the new layout.
    setPreset(name) {
      this.preset = isPadPresetName(name) ? name : "default";
      this._release();
      this._resetTether();
      this._dtDir = 0;
      this._resync = true;
      return this.preset;
    },

    // directional double-tap dash (opt-in). A tap is a rising edge from neutral;
    // the second same-direction tap within the window fires a dash (steered by the
    // held direction). Left/Right only — Up is Jump; Down needs an airborne check.
    _detectDoubleTapDash(gp, ax, dt) {
      const dpL = this._down(gp, 14),
        dpR = this._down(gp, 15);
      let dir = 0;
      if (dpL) dir = -1;
      else if (dpR) dir = 1;
      else if (ax <= -0.65) dir = -1;
      else if (ax >= 0.65) dir = 1;
      const nearNeutral = !dpL && !dpR && Math.abs(ax) < 0.25;
      this._dtT += dt;
      if (this._dtT > PAD_CONFIG.doubleTapWindow) this._dtDir = 0;
      if (dir !== 0 && this._dtLastDir === 0) {
        // rising edge from neutral
        if (dir === this._dtDir && this._dtT <= PAD_CONFIG.doubleTapWindow) {
          Input.tDash = true;
          semantic.push({ type: "dash", x: dir * 1000, y: 0 });
          this._dtDir = 0;
        } else {
          this._dtDir = dir;
          this._dtT = 0;
        }
      }
      if (dir !== 0) this._dtLastDir = dir;
      else if (nearNeutral) this._dtLastDir = 0;
    },

    // rumble via the Gamepad haptics API (no-op where unsupported / when off).
    rumble(strength, ms) {
      if (PAD_CONFIG.vibration === "off" || !this.connected) return;
      const scales: Readonly<Record<Exclude<GamepadSettings["vibration"], "off">, number>> = {
        low: 0.4,
        medium: 0.7,
        high: 1,
      };
      const scale = scales[PAD_CONFIG.vibration];
      const gp = navigator.getGamepads()[this.index];
      const modernActuator = gp?.vibrationActuator;
      const legacyActuator = gp?.hapticActuators?.[0];
      if (modernActuator === undefined && legacyActuator === undefined) return;
      const effectiveStrength = strength === undefined || strength === 0 ? 0.5 : strength;
      const duration = ms === undefined || ms === 0 ? 120 : ms;
      const mag = Math.max(0, Math.min(effectiveStrength * scale, 1));
      try {
        if (modernActuator !== undefined)
          void modernActuator.playEffect("dual-rumble", { duration, strongMagnitude: mag, weakMagnitude: mag * 0.7 });
        else void legacyActuator?.pulse(mag, duration);
      } catch {
        /* Controller haptics are optional. */
      }
    },

    // resolved glyph for a Gamepad-API button index, honouring the glyph-style setting.
    _glyphStyle() {
      const s = PAD_CONFIG.glyphStyle;
      if (s !== "auto") return s;
      const id = (navigator.getGamepads()[this.index]?.id ?? "").toLowerCase();
      if (/dualsense|dualshock|playstation|sony|054c/.test(id)) return "playstation"; // 054c = Sony vendor id
      return "xbox"; // best neutral fallback for web audiences
    },
    glyph(index) {
      const style = this._glyphStyle();
      const PS = { 0: "✕", 1: "◯", 2: "▢", 3: "△", 4: "L1", 5: "R1", 6: "L2", 7: "R2", 8: "Create", 9: "Options" };
      const XB = { 0: "A", 1: "B", 2: "X", 3: "Y", 4: "LB", 5: "RB", 6: "LT", 7: "RT", 8: "View", 9: "Menu" };
      const GN = {
        0: "South",
        1: "East",
        2: "West",
        3: "North",
        4: "LB",
        5: "RB",
        6: "LT",
        7: "RT",
        8: "Select",
        9: "Start",
      };
      const map: Readonly<Record<number, string>> = style === "playstation" ? PS : style === "generic" ? GN : XB;
      return map[index] ?? `#${String(index)}`;
    },
    // primary glyph for a preset action (prefers a shoulder so the right thumb stays
    // on the blade). Used by dynamic control prompts.
    bindingLabel(action) {
      const P = PAD_PRESETS[this.preset];
      const arr = P[action];
      if (arr.length === 0) return "";
      const shoulder = arr.find((i) => i >= 4 && i <= 7);
      const first = arr[0];
      return first === undefined ? "" : this.glyph(shoulder ?? first);
    },

    _setHeld(code, on) {
      if (on && !this._held.has(code)) {
        this._held.add(code);
        if (!Input.held.has(code)) {
          Input.pressed.add(code);
        }
        Input.held.add(code);
      } else if (!on && this._held.has(code)) {
        this._held.delete(code);
        Input.held.delete(code);
      }
    },

    // is button `i` active this frame? Triggers (L2/R2 = 6/7) count via the analog
    // threshold too, since many browser pads never latch `.pressed` on a trigger.
    _isDown(gp, i) {
      const b = gp.buttons[i];
      if (!b) return false;
      if (i === 6 || i === 7) return b.pressed || b.value >= PAD_CONFIG.triggerThreshold;
      return b.pressed;
    },
    // edge helper: fires once per press of pad button `i`
    _edge(gp, i) {
      const on = this._isDown(gp, i);
      const was = !!this._prev[i];
      this._prev[i] = on;
      return on && !was;
    },
    _down(gp, i) {
      return this._isDown(gp, i);
    },
    // fire if ANY assigned button produced a rising edge (updates _prev for all of
    // them so no assigned button goes stale); held if ANY assigned button is down.
    _edgeAny(gp, arr) {
      let fired = false;
      for (const i of arr) {
        if (this._edge(gp, i)) fired = true;
      }
      return fired;
    },
    _downAny(gp, arr) {
      return arr.some((i) => this._isDown(gp, i));
    },
    // View: a tap (released with no shortcut pressed) is the Playground menu's key, which opens
    // the menu in play and closes it in the menu; held in play, the D-pad and Y are the
    // Playground's shortcuts instead of movement. Outside the Playground none of these keys acts.
    _viewLayer(gp, uiMode) {
      const view = this._isDown(gp, 8);
      for (const [button, action] of VIEW_LAYER)
        if (this._edge(gp, button) && view && !uiMode) {
          Input.pressed.add(keyFor(action));
          this._viewUsed = true;
        }
      if (this._edge(gp, 8)) this._viewUsed = false;
      else if (!view && this._viewWas && !this._viewUsed)
        Input.pressed.add(keyFor(uiMode ? "close-menu" : "playground-menu"));
      this._viewWas = view;
      return view && !uiMode;
    },
    // movement: left stick beyond the (tunable) left deadzone, or dpad, -> held keys
    _move(gp, ax, ay, deadL, dpad) {
      this._setHeld(keyFor("move-left"), ax < -deadL || (dpad && this._down(gp, 14)));
      this._setHeld(keyFor("move-right"), ax > deadL || (dpad && this._down(gp, 15)));
      this._setHeld(keyFor("move-up"), ay < -0.5 || (dpad && this._down(gp, 12))); // up (dash aim / climbs)
      this._setHeld(keyFor("move-down"), ay > 0.55 || (dpad && this._down(gp, 13))); // hold to drop through platforms
    },
    _anyMenuInputDown(gp) {
      const stick = Math.max(Math.abs(gp.axes[0] ?? 0), Math.abs(gp.axes[1] ?? 0));
      return stick > MENU_DEAD || gp.buttons.some((_, index) => this._isDown(gp, index));
    },

    poll(dt, uiMode) {
      if (this.toastT > 0) this.toastT -= dt;
      Input.padConfirmHeld = Input.padMenuHeld = false;
      if (!this.connected) return;
      const gp = navigator.getGamepads()[this.index];
      if (!gp) return;
      // A held across a screen change must be released before that screen's confirm arms.
      Input.padConfirmHeld = this._isDown(gp, 0);
      Input.padMenuHeld = this._anyMenuInputDown(gp);
      // post preset-switch: adopt the current physical button states as the baseline so
      // a button held across the switch is not read as a fresh press in the new map.
      if (this._resync) {
        for (let i = 0; i < gp.buttons.length; i++) this._prev[i] = this._isDown(gp, i);
        this._resync = false;
      }
      const dead = PAD_CONFIG.dead;
      const ax = gp.axes[0] ?? 0,
        ay = gp.axes[1] ?? 0; // left stick
      const rx = gp.axes[2] ?? 0,
        ry = gp.axes[3] ?? 0; // right stick
      const lMag = Math.hypot(ax, ay),
        rMag = Math.hypot(rx, ry);

      // pad-activity detector (hides the on-screen touch controls while padding)
      const anyBtn = gp.buttons.some((_button, index) => this._isDown(gp, index));
      if (anyBtn || lMag > dead || rMag > dead) this._activeT = 2.5;
      this._activeT = Math.max(0, this._activeT - dt);
      this.active = this._activeT > 0;

      // claim UI ownership on MEANINGFUL activity only — a firmer threshold than the
      // deadzone so resting-stick drift can never steal the cursor from mouse/touch.
      const actThresh = dead + PAD_CONFIG.activityBias;
      if (anyBtn || lMag > actThresh || rMag > actThresh) Input.setMode("gamepad");
      const P = PAD_PRESETS[this.preset],
        tDown = this._downAny(gp, P.tether);
      if (!tDown) this._tetherBlocked = false;

      const layer = this._viewLayer(gp, uiMode); // true: the D-pad is the Playground layer, not movement
      if (uiMode) {
        // ---- menus: dpad / left stick step focus in ALL FOUR directions, A confirms,
        // B backs out. Left/Right were previously dropped; now emitted with dominant-
        // axis resolution so a diagonal never fires two nav events in one repeat.
        this._navT -= dt;
        const step = menuStep(gp, (button) => this._down(gp, button));
        const navKey = step === null ? null : keyFor(step);
        if (navKey && (navKey !== this._navKey || this._navT <= 0)) {
          Input.pressed.add(navKey); // menuUp/Down/Left/Right (and the Prev/Next wrappers) read these
          this._navT = PAD_CONFIG.menuRepeat;
        } else if (!navKey) this._navT = 0;
        this._navKey = navKey;
        if (this._edge(gp, 0)) Input.pressed.add(keyFor("confirm")); // A = confirm
        if (this._edge(gp, 1)) Input.padBack = true; // B = back (game routes to BACK)
        if (this._edge(gp, 2)) {
          Input._uiContext1 = true;
          Input.pressed.add("Context1"); // survives until the UI coordinator consumes this frame
        } // Square/X = screen-primary shortcut
        // right stick = scroll intent for the active panel (px/frame, curved), axis-locked
        // to whichever direction dominates once past the scroll deadzone.
        const sDead = PAD_CONFIG.menuScrollDead,
          sMax = PAD_CONFIG.menuScrollMaxSpeed;
        let sx = 0,
          sy = 0;
        if (rMag > sDead) {
          const nx = Math.abs(rx),
            ny = Math.abs(ry);
          if (ny >= nx) {
            const n = Math.min((ny - sDead) / (1 - sDead), 1);
            sy = Math.sign(ry) * n * n * sMax * dt;
          } else {
            const n = Math.min((nx - sDead) / (1 - sDead), 1);
            sx = Math.sign(rx) * n * n * sMax * dt;
          }
        }
        Input.padScrollX = sx;
        Input.padScrollY = sy;
        // shoulders switch tabs, triggers page — fed to the unified UI action channel
        if (this._edge(gp, 4)) Input._uiTabPrev = true; // L1 = previous tab
        if (this._edge(gp, 5)) Input._uiTabNext = true; // R1 = next tab
        if (this._edge(gp, 6)) Input._uiPageUp = true; // L2 = page up
        if (this._edge(gp, 7)) Input._uiPageDown = true; // R2 = page down
        if (this._edge(gp, 9)) Input.tPause = true; // Start toggles: resumes from the pause screen
        this._release();
        Input.setPadTether(false);
        this._tetherLatched = false; // no movement or tether while in menus
        this._tetherWas = tDown;
        if (tDown) this._tetherBlocked = true;
        return;
      }

      // ---- gameplay ----
      this._navKey = null;
      this._navT = 0;
      Input.padScrollX = 0;
      Input.padScrollY = 0; // scroll intent is menu-only
      const deadL = PAD_CONFIG.deadL,
        deadR = PAD_CONFIG.deadR;
      this._move(gp, ax, ay, deadL, !layer);
      Input.syncSemanticMovement();

      // actions resolved from the active preset (match the touch edges so every
      // consumer just works). Any button assigned to an action fires it.
      if (this._edgeAny(gp, P.jump)) {
        Input.tJump = true;
        semantic.push({ type: "jump", phase: "pressed" });
      }
      if (this._edgeAny(gp, P.dash)) {
        Input.tDash = true;
        semantic.push({
          type: "dash",
          x: ((Input.right() ? 1 : 0) - (Input.left() ? 1 : 0)) * 1000,
          y: ((Input.down() ? 1 : 0) - (Input.up() ? 1 : 0)) * 1000,
        });
      }
      if (this._edgeAny(gp, P.throw)) {
        Input.rmb = true;
        this._tetherLatched = false;
        semantic.push({ type: "weapon", intent: "throw", phase: "pressed" });
      } // throwing releases a toggled tether
      if (this._edge(gp, 9)) {
        Input.tPause = true;
        semantic.push({ type: "pause" });
      } // Start (universal pause)
      // optional directional double-tap dash (off by default) — never replaces the bound button
      if (PAD_CONFIG.doubleTapDash) this._detectDoubleTapDash(gp, ax, dt);
      // tether-tighten: HOLD (held button) or TOGGLE (edge flips a latch). Its own channel,
      // so a real mouse hold is never overwritten.
      if (PAD_CONFIG.tetherMode === "toggle") {
        if (tDown && !this._tetherWas && !this._tetherBlocked) this._tetherLatched = !this._tetherLatched;
        Input.setPadTether(this._tetherLatched);
      } else {
        Input.setPadTether(tDown && !this._tetherBlocked);
        this._tetherLatched = false;
      }
      this._tetherWas = tDown;

      // right stick = radial blade aim, sharing the touch STICK channel (tunable deadzone + sensitivity)
      if (rMag > deadR) {
        const eff = Math.min(((rMag - deadR) / (1 - deadR)) * PAD_CONFIG.aimSens, 1);
        Input.stickAim = { x: (rx / rMag) * eff, y: (ry / rMag) * eff };
        semantic.setAimVector(rx, ry);
        Input.steerAim("gamepad");
        this._stickWas = true;
      } else if (this._stickWas) {
        Input.stickAim = null;
        Input.touchAim = false;
        this._stickWas = false;
      }
    },
  };
  PAD.init();
  return { PAD, PAD_PRESETS };
}
