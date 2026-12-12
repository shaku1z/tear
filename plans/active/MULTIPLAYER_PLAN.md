# Multiplayer plan

## Authority metadata

- **Owner:** Lead (the single working session)
- **Status:** Active
- **Closure condition:** Every "done when" line of steps 1 to 5 holds, solo play is unchanged by `pnpm test:determinism` and the tutorial gold, and `pnpm check:functional` passes from the final commit.

## Why

The owner asked for multiplayer on 2026-12-03 and approved this plan the same day ("I also approve ur
multiplayer plan"). The owner rejected a plan built around a server running the game and offline
scaffolding first ("we aren't doing a stupid simulator"). Every step below ships something players use,
except step 1, which proves the base the others stand on.

**Players see, at the end:**

- **Co-op:** two players in one run on one screen, first on one computer and then online with a friend
  from a link. Endless first, then Gauntlet and boss fights, then Adventure.
- **Duel:** one player against another online, on a duel stage, best of five rounds.

## How it works

Tear already re-plays any run exactly from its seed, its start choices and the player's actions at
ticks. That is what a replay is (`src/replay/record.ts`). The detached world re-runs the run and checks
its state against a hash taken every second (`REPLAY_CHECKPOINT_TICKS`), and replays match live play
frame for frame (#423).

Multiplayer is the same run with two players' actions. Each player's machine runs the real game, and
only actions cross the network.

- **No game server and no second simulation.** No server runs the game, and no world state is streamed.
  The one online service is a relay. It holds a room, checks the wire format and forwards the players'
  actions and synchronization messages without running the simulation.
- **Honest play:** both machines run the same game and compare the state hash every second. A modified
  game disagrees, and the match stops. Ranked play, which is not planned, would add a referee that
  re-runs a finished match's record, as replay verify does today.
- **Records:** a multiplayer match is a replay record with each action's player. No new store.
- **Input delay, then rollback:** online play first waits for both players' actions each tick, with a
  small input delay set from the ping (step 3). Rollback then predicts the other player and re-runs
  the few ticks since when their actions arrive, so your own player responds as in solo (step 4).

**Why not a match server:** a game that cannot reproduce a run from its inputs needs a server to own
the state. Tear can. A server would add a second place the game runs, cost money per match, and make
the local player feel worse. The inside-the-game work is the same either way, and this plan keeps all
of it: one world with several players, each player's own weapon settings, hits and kills credited to
whoever made them, enemies choosing a target player, and projectiles knowing whose they are.

## Permanent multiplayer hosting constraint

Multiplayer infrastructure must cost $0 for every mode and deployment. Use only services with hard
free limits. Subscriptions, paid servers or APIs, usage-based charges, automatic upgrades and
billable fallbacks are outside this plan. If a service can start charging or ceases to meet this
requirement, keep online play disabled until a compatible free setup is available. At free capacity,
show that rooms are unavailable and let players try again later. Solo and local co-op remain
available. Check the budget again before enabling another online mode.

Online match results save rewards and replays on each device. They leave automatic cloud
leaderboards, replay uploads, profile pushes and run telemetry out of the match.

The existing SQLite-backed Cloudflare room relay fits Workers Free for an invite-only pilot.
WebSockets work across networks with a reachable HTTPS endpoint. Direct WebRTC with free STUN
could save relay traffic, but still needs signaling and cannot connect every pair of networks without
TURN. Metered TURN is outside the constraint. Rollback and Duel may reuse the room transport
subject to the same capacity and acceptance checks. See [relay setup and capacity](../../DEPLOYMENT.md#online-endless-relay).

## What the code has today (verified 2026-12-03 on main `0005ad0f`)

| Fact | Where | What it means |
|---|---|---|
| A run re-plays exactly from its seed, start choices and actions, with a state hash every 120 ticks | `src/replay/record.ts`, `src/replay/verify.ts` | Sending only actions works. This is the base. |
| The Echo already runs a second real `Player` and `Blade` with its own input | `src/gameplay/entities/mirror.ts` | Player and blade physics already run twice in one world. The single-player assumptions are in the world around them. |
| The world has one `player()` and one `blade()` | `src/gameplay/runtime/tear-world-context.ts`; about 70 files use them | The main refactor: the world holds a list of players. Solo is a list of one. |
| Weapons, upgrades and meta progress write about 45 shared settings | mostly `upgrades.ts` (about 20), `weapons.ts` (14) and `progression/meta.ts` (about 9) | Two players' builds would overwrite each other. Each player gets their own settings. |
| A command carries no player | `src/domain/envelopes.ts` | An action gets a player number, and the replay record format steps a version. |
| A world snapshot covers only part of the state | `src/gameplay/snapshot/` | Not enough for rollback. The tick-7538 divergence #402 fixed came from state outside the hash. |
| One canonical tick costs 1.1 to 1.3 ms p95 in the 4× constrained scenario on the hosted runner (budget 3 ms) | `docs/PERFORMANCE_BUDGETS.md`, "Cost of one tick" | Re-running a few ticks per frame for rollback is affordable on desktop. Late Endless waves get measured. |
| 197 calls to `Math.sin`, `cos`, `atan2`, `hypot` and `exp` in game rules | 46 files under `src/gameplay`, `src/simulation`, `src/domain` | Browser engines need not round these alike. No check runs a replay in Firefox or WebKit. |
| Story scenes run on frame time until cinematics PR 8 | `plans/active/CINEMATICS_OVERHAUL.md` | Adventure co-op waits for PR 8. Endless and Gauntlet don't. |

## Failure modes (written first)

1. **Solo changes while players become a list.** Caught by `pnpm test:determinism`, the tutorial gold,
   and the per-weapon replay parity check (`tests/browser-replay-matches-live.js`) on every PR.
2. **Two machines drift apart without anyone noticing.** Caught by the per-second hash exchange in
   online play, and in step 1 by the same replay re-run in Chromium, Firefox and WebKit.
3. **Players overwrite each other's settings.** Caught by a test that builds every pair of weapons in
   both orders, with different upgrades, and checks each player's own values.
4. **A boss or enemy still assumes one player.** Caught by a content-wide test: every enemy and boss
   move takes its target from the targeting rule, run with two players over every definition. Never a
   per-boss branch.
5. **Credit goes to the wrong player.** Scripted two-player scenarios check whose hooks and weapon tuning
   apply to kills, statuses and reflected projectiles, and that both players' points and tricks count toward
   the shared team score and combo. The outcome pays coins once from the combined score to the local profile.
6. **Rollback misses state**, including the random streams and every value the hash reads. Caught by
   save, restore and re-run giving the same hash, for every weapon, mid-throw, mid-parry, in each boss
   fight and with many projectiles.
7. **Online feels worse than the numbers say.** Caught by measured input delay and rollback depth at
   set pings, shown on screen during play. Online co-op does not ship after step 3 alone if the feel at
   a typical ping is not acceptable.

## Steps

One working session does them in order. Each step is one or a few pull requests.

### 1. The same game on every machine

- **Cross-engine check:** a replay recorded in Chromium re-runs in Chromium, Firefox and WebKit, and the
  hash matches every second.
- **Math:** the game's math moves into `src/domain/geometry.ts` as functions that give the same answer
  in every engine. A lint rule then refuses, in game rules, every `Math` function whose result an engine
  may round its own way (all but the exact ones such as `sqrt`, `abs`, `floor`, `min` and `max`), and
  the `**` operator, as it refuses `Math.random` today. `**` goes through the engine's `pow` even for a
  whole exponent, so game rules multiply with `GameMath.powInt` instead.
  - **Measured (2026-12-03):** Node 24's `sin`, `cos`, `atan2` and `exp` equal an fdlibm port on millions
    of inputs, and headless Chrome 149 differs from it on 2 to 18 percent of them. `GameMath` is that port,
    so Node's results, the determinism stream and the tutorial gold do not change. Only meta upgrades move:
    from level 3 or so, `powInt` can differ from `**` in the last bit (one part in 10^16). Each port costs 4 to 50 ns
    more per call than the native one in Node, tens of microseconds in a tick of about 1.2 ms.
  - **Ruleset v26:** a replay recorded in Chrome before the change would play out differently, so it shows
    "Recorded before the game's math became the same in every browser".
- **Window size:** the world's size never depends on the browser window. Live play and the detached
  world both take the width from `config.view.w`.
  - **Found 2026-12-03:** already true. The live surface's width is `CONFIG.view.w`
    (`src/app/shell/browser-runtime.ts`) and nothing writes the view size; the window only scales and
    letterboxes the picture. The cross-engine check keeps it so: it records in a 5:4 window of 1280 by 1024.
- **Cross-engine check (`tests/browser-replay-cross-engine.js`, `browser` gate group):** three live runs
  (Endless with the sword and the Riftlock, the Warden in Boss Rush) recorded in Chromium verify in
  Chromium, Firefox and WebKit, and in each engine `GameMath` gives Node's results bit for bit.
  - **Measured 2026-12-03:** the state hash keeps positions to a thousandth, and the three runs verified in
    all three engines with the engines' own `Math` too, before #436. The engines' own `Math` differs from
    Node's in every engine (Chrome: sin, cos, atan2, exp; Firefox: sin, cos, hypot, `**`; WebKit: all six),
    so the check judges `GameMath` directly as well as the runs. It takes about 80 s.
- **Players see:** nothing in play. Replays and leaderboard runs recorded before ruleset v26 show
  "Recorded before the game's math became the same in every browser", as for any ruleset step.
- **Done when:**
  - [x] The cross-engine check passes in all three engines.
  - [x] The lint rule refuses a new inexact `Math` call or `**` under `src/gameplay`, `src/simulation` and
    `src/domain`, with a test listing every function it refuses.
  - [x] `pnpm test:determinism` and the tutorial gold are unchanged.

### 2. Two players in one world: local co-op

- **Players:** the world holds a list of players; solo is a list of one, with no second code path.
- **Own settings:** each player has their own weapon and upgrade settings, which replace the shared
  writes.
- **Hits and credit:** per player. One player's hit never blocks the other's. Score, combo and the end-of-run
  coin award are shared. Each player still chooses and receives their own wave upgrades.
- **Results follow-up:** show each player's contribution alongside the team score, with one shared reward.
- **Enemy targeting:** enemies and bosses pick a target player when an attack's tell starts and keep it
  for that attack. This is a shared-layer rule set by a definition field.
- **Down and revive:** a player at 0 HP goes down, and the other revives them by staying close for a few
  seconds. The run ends when both are down.
- **Wave rewards:** each player picks their own, and the fight waits for both.
- **Difficulty:** scales with the number of players through definition fields: enemy count first, then
  health.
- **Screen:** both players on one screen, each in their own colour, with their own health and weapon on
  the HUD.
- **Input:** one player on keyboard and mouse, the other on a controller, or two controllers.
- **Records:** each action carries its player, a new record format version. A co-op run is a replay.
  Solo records of the current version stay readable and verify as before.
- **Players see:** PLAY gets **Co-op**. A second player joins by pressing a button on a controller.
  Endless first.
- **Pull requests, in order** (each ships with its first user; solo stays unchanged by
  `pnpm test:determinism` and the tutorial gold unless a ruleset step says otherwise):
  1. **Own tuning:** each player owns a tuning record in `CONFIG.players` (`src/config/player-tuning.ts`:
     `player`, `dash`, `blade`, `weapons`, `skill`, `resilience`, `status`, `trick` and the score and coin
     multipliers). Weapons, upgrades, meta upgrades and difficulty write the owner's record, and the
     player's and blade's code reads it. Rules decided 2026-12-03 by the lead: an upgrade changes its
     owner's own tuning, and the few that change enemies (`enemy.knockbackTaken`, `ranged.knockbackTaken`)
     change the world's shared tuning, for both players. A burn, bleed or mark takes the strength of the
     player who put it on and keeps it (ruleset v27). The Echo reads the record of the player it copies.
     The tuning half of failure mode 3's test comes with it.
  2. **Own upgrades:** each player's upgrade state (`run.mods`: owned upgrades, their hooks and counters)
     moves from the run to its player (`player.mods`). No ruleset step: the canonical state a replay
     hashes holds no upgrades. The Echo copies the upgrades and starting weapon of the player it copies.
     The upgrade half of failure mode 3's test comes with it.
  3. **Players list and actions**, in two pull requests:
     - **3a, actions carry their player:** an action names its player (`player`, left out for player 0, so
       a solo record keeps its bytes) and the record format steps to version 4; this build reads version 3
       records as player 0's actions. Until 3b, an action or a record for a player the world does not hold
       is refused by name.
     - **3b, every player steps:** the world holds a list of players and blades, input is read per player,
       and each player's movement, blade and hits run through a per-player slot in both the live and the
       detached host. Its first user is a scripted two-player Endless run that re-plays exactly from its
       record. Each part of a tick runs for every player before the next part, so solo keeps its order.
       Still the first player's until the PRs below: what enemies, bosses and projectiles aim at (4), and
       death (5b) and the statuses' upgrade owner (5a). A world of two players keeps no checkpoint yet, so a watch
       or race of a co-op run re-simulates from its seed; step 4's complete save and restore adds them.
  4. **Targeting**, in two pull requests. The rule lives in `src/gameplay/combat/player-targeting.ts`: an
     enemy or boss keeps its target while a move is live (from its tell to its end), and at rest takes the
     nearest player, leaving the one it has only for a player nearer by more than `TARGET_SWITCH_MARGIN`.
     It is one rule for all content; a definition field comes with the first enemy that needs another one.
     - **4a, enemies, bosses and their shots:** every enemy and boss acts on its target; the Echo fights its
       host's target; a boss watches its target camp on a ledge; a Warlock shot curves toward its shooter's
       target. Every hostile shot, blast, mine and boss zone reaches every player, and what it does to a
       player runs with that player acting (`as-player`), so the hit player's own Phase Step, shield and
       slow apply. Failure mode 4's content-wide test (`tests/unit/enemy-targeting-rule.test.ts`) runs every
       enemy, support and boss with the near player first and then second in the list and needs the same
       fight both times.
     - **4b, stage objects:** the Aurora Track, Bloom Wells, stage contact damage, the White Hart's routes,
       the Rootbound's cage and the Rootbinder's snare take every player (a snare names the player it marked,
       one snare and one immunity per player), and the content-wide test runs each enemy on its home stage.
       Stage objects name players `player`, `player:1` (and blades `blade`, `blade:1`) through
       `playerActorId`; the Aurora Track moves each player with their own tuning.
     The Source's void run is Adventure only (Endless never reaches the Source), so it goes with step 6.
  5. **Credit, down and revive, difficulty, wave rewards**, in four pull requests:
     - **5a, credit:** a kill goes to the player whose hit, shot or status earned it, and resolves with that
       player acting, so their own kill upgrades, tuning and score apply (`recordCredit` in
       `src/gameplay/combat/player-targeting.ts`). A bleed or burn keeps the slot of the player who put it on
       (`bleedBy`, `burnBy`), a shot keeps the player who fired or turned it (`shotBy`), and a death that
       starts while a player acts is theirs; a boss keeps it through its death animation (`deathBy`). The
       burner's own Cinder slows what they burn. The first player's slot is never written, so solo state is
       unchanged. Failure mode 5's scenarios are in `tests/unit/kill-credit.test.ts`. The credited player's
       score multiplier feeds the team score; the run has one shared combo and end-of-run coin award.
     - **5b, down and revive:** a player at 0 HP with no revive of their own goes down while a teammate
       stands (`resolvePlayerDeath` in `src/gameplay/combat/combat-tail-runtime.ts`). A down player takes no
       input (`DOWN_INPUT` in the input adapter) and no damage, and no enemy takes them while anyone stands
       (`targetable` in `player-targeting.ts`). A standing teammate within `REVIVE.radius` for
       `REVIVE.seconds` brings them back at `REVIVE.hpFraction` of their health; progress drains at the same
       rate while nobody is near (`stepRevives`). The run ends when the last standing player falls; co-op has
       no ad continue. `down` and `reviveT` are hashed. Scenarios: `tests/unit/coop-down-revive.test.ts`.
     - **5c, difficulty:** a fight grows with each player after the first through one definition,
       `TEAM_SCALING` in `src/gameplay/run/wave-rules.ts`: a wave takes more enemies first (`enemyCount`) and a
       little more health (`enemyHealth`); a boss or mini-boss, which cannot come in greater numbers, takes
       `bossHealth` on its wave spec. The wave planner reads the run's player count from the world, so the
       values hold for any team size and every wave mode. One player's waves are exactly as they were (no field
       is written). Scenarios: `tests/unit/coop-difficulty.test.ts`.
     - **5d, wave rewards:** each player picks their own, and the next wave waits for both
       (`createTeamRewardRuntime` in `src/gameplay/run/reward-runtime.ts`). A wave's reward opens one draft per
       player, rolled from their own upgrades and applied to them; after a boss each player takes their own
       tier-ups, or a draft when they have none, and any player's tier-ups open the boss reward. A pick reaches
       the reward of the player whose action it is (`seat` in `src/app/world/detached/action-routing.ts`), and
       the live replay tap records that player with it. The second player's reward progress (special block,
       specials offered, reserved pick) is kept in `run.otherRewards`; the first player's stays on the run, so
       solo state is unchanged. The run's screen shows a player still choosing; PR 6 gives each player their own
       reward screen. Scenarios: `tests/unit/coop-wave-rewards.test.ts`.
  6. **Screen, HUD, joining and the Co-op entry in PLAY**, in three pull requests (decided by the lead,
     2026-12-06):
     - **6a, joining and a second player's input:** the input buffer keeps one lane per player under one
       sequencer (`lane(player)` in `src/input/semantic-buffer.ts`), so a tick's actions are numbered in player
       order and recording and discards cover every player. A controller joins as player 2 by pressing Start on
       the Co-op row while it is open, unless it is the controller player 1 is using (input mode "gamepad");
       a joined controller drives only player 2 (`src/input/coop-seats.ts`), and player 1's controller reader no
       longer sees it. A run started with player 2 joined starts with them (`otherPlayers`), and each player is
       drawn in their own colour. The Co-op row is an engineering surface (the setup screen's DEV section)
       until 6c.
     - **6b, HUD and reward screens:** under player 1's vitals, each other player has a line with their number
       in their colour, their health and their weapon, or DOWN and how far the revive has come. A reward
       screen shows the first player still choosing, titled with their number in a team, with that player's own
       upgrades, and a pick on it is that player's (`chooser` in `createTeamRewardRuntime`). Outside play a
       joined controller works the menus beside player 1's: it steps focus and confirms, with no back, so either
       player can make the pick on screen. The ad continue is already single-player only (5b).
     - **6c, the Co-op entry:** the CO-OP control on the Endless setup screen is offered to players
       (`feature:coop` is a release surface), right of START (the engineering seed-race button moves to the
       footer row when both show); "Co-op" is in the terminology
       registry; the pause screen lists every player's abilities, each marked P1 or P2 (the results screens
       list none). The touch layout has no CO-OP control: co-op needs a controller for each player.
- **Done when:**
  - [x] Failure modes 1, 3, 4 and 5 have their tests, and they pass. The build check covers all 25 ordered weapon
    pairings in both upgrade orders. The kill-credit, reflected projectile and outcome tests cover player
    attribution and the shared score, combo and payout.
  - [x] A scripted two-player Endless run replays exactly for every ordered weapon pairing
    (`tests/unit/coop-endless-replay.test.ts`).
  - [x] The owner played local co-op with a keyboard and connected controller and reported that it worked well.
    The browser check also exercised two emulated controllers, including the second controller connecting
    after the first took control.

### 3. Online co-op

- **Room:** one player makes a room and sends a link; the friend opens it and joins.
- **Relay:** a WebSocket relay on Workers Free, one SQLite-backed Durable Object per room. It
  passes room messages and hibernates when idle. The owner verifies the account's free plan before
  approving hosted use.
- **Lockstep:** each tick waits for both players' actions. Input delay is set from the measured ping and
  shown on screen.
- **Hash checks:** the players swap the state hash every second. If they differ, the match ends with a
  clear message, and both records are kept.
- **Same build:** both players run the same build, or the game says to refresh.
- **Leaving:** a player who leaves is out from an agreed tick, and the other plays on alone.
- **Availability:** an unavailable room returns players to the lobby. If a paired room stops
  responding, the game stops the online run through its existing replay-saving path.
- **Players see:** Co-op gets **Invite a friend**, with a link and a short code.
- **Done when:**
  - [ ] Two machines play a full Endless run, and both records re-play to the same final hash.
  - [ ] With a network delay harness: at 80 ms ping the input delay is at most 6 ticks (50 ms), and a
    30-minute run at 150 ms ping with 2% packet loss ends with no hash mismatch.
  - [ ] The owner has played online co-op with a friend and said whether it feels right.

### 3b. Online stabilization (owner playtest, 2026-12-12)

The owner played step 3 and found it not yet playable: online froze in a normal-sized or fullscreen
window, the room was an HTML dialog unlike the rest of Tear, INVITE A FRIEND sat on top of DRILLS, only the
guest's weapon crossed the network, and one shared reward screen let either player pick for the other.
This comes before rollback and before any new mode.

- **Steady speed in any window (PR S1):** found by playing two real Chrome windows through the local
  relay. The fixed-step clock dropped the time a tick spent waiting for the teammate's input, so whenever
  either window drew below the tick rate (120) both players' runs slowed: 64 ticks a second with one
  window maximized at 99 fps, and lower as a larger window's frame rate falls. The clock now keeps that
  time (up to its catch-up limit) and catches up when the input arrives: 120 ticks a second with one
  window at 50 fps. Solo never waits for input, so it is unchanged.
- **One MULTIPLAYER control (PR S2):** CO-OP and INVITE A FRIEND become one MULTIPLAYER control on the
  Endless setup, in CO-OP's place, so nothing overlaps DRILLS. It opens a Multiplayer screen drawn with
  the game's own components over the living background, with **Local** (join a controller, as CO-OP did)
  and **Online** (the room). The online room shows both players, their weapons and loadouts, whether each
  is ready, the code and link to copy, the ping and input delay, and connection problems. The HTML dialog
  goes. During play, a "waiting for teammate" line shows while the run holds for the other player.
- **Each player's own loadout (PR S3):** the room exchanges each player's start loadout: weapon,
  permanent upgrades, equipped cosmetics. The run's start choices carry it per player, as `otherPlayers`
  already carries the weapon, so a replay of the match re-plays with both loadouts. Rewards each player
  earns follow their own modifiers. No second progression store.
  Done in S3: a teammate's ranks and restored trail travel in `otherPlayers` (a local second player has
  none and keeps the baseline loadout, as before); every player's look is in the record's `look`; each
  device's coins grow with its own player's Coin Magnet and Fortune.
- **Own reward screens online (PR S4):** online, each player sees only their own draft, at the same time
  as their teammate, with a 20-second timer that picks a random valid choice when it runs out. The next
  wave starts as soon as both have chosen. Each player's draft is rolled from their own stream, so the two
  drafts differ. Rerolls, reserves, special evolutions and per-player eligibility stay as they are. Local
  co-op keeps one screen at a time, since both players share it.
  Done in S4: the second player drafts from their own stream (`draft-player-2`, left out of a snapshot
  until drawn from, so one player's runs are unchanged); their first offer leaves out the cards the first
  player was offered unless too few remain; the run holds at the reward tick until the teammate has
  chosen; a timed-out pick is sent as an ordinary pick. Ruleset v30.
- **Players see:** a MULTIPLAYER control on the Endless setup, a Multiplayer screen like the rest of
  Tear, online play at full speed in any window, their own loadout in the match, and their own reward
  screen with a timer.
- **Done when:**
  - [x] Two real browser windows play online Endless at 120 ticks a second with either window maximized,
    fullscreen or resized during the match (PR S1, S2).
  - [x] Nothing on the Endless setup overlaps at any supported window size (PR S2's browser check).
  - [x] A match's records re-play with each player's own weapon, permanent upgrades and cosmetics (PR S3).
  - [x] Online, both players choose their own rewards at once, and a timed-out pick is a valid choice
    both machines agree on (PR S4).
  - [ ] The owner plays it with a friend and says whether it feels right.

### 4. Rollback

- **Complete save and restore:** every tick's whole world can be saved and restored, proved by failure
  mode 6.
- **Rollback:** your own actions apply at once. The other player's are predicted and re-run on arrival.
- **Fallback:** if rollback costs too much in late Endless waves on a 4× throttled machine, the game adds
  a tick or two of input delay there. Never a lower tick rate.
- **Replay seeking** gets instant from the same work.
- **Players see:** online co-op responds like solo, and replays jump to any moment at once.
- **Done when:**
  - [ ] Failure mode 6's test passes.
  - [ ] At 100 ms ping (about 12 ticks re-run), frame work p95 stays within the desktop frame budget
    (16.67 ms) in a late Endless wave. On the 4× constrained profile it stays within that profile's 20 ms
    frame-work budget, with the fallback input delay if needed.

### 5. Duel

- **Combat:** player blades hit players, and blades clash as they do with the Echo. Two hits on the same
  tick are a trade.
- **Match:** a duel stage, best of five rounds, every weapon allowed, no upgrades, and a rematch.
- **Players see:** PLAY gets **Duel**: invite a friend, pick a weapon, fight.
- **Done when:**
  - [ ] All 25 weapon pairings, mirrors included, pass a scripted duel that re-plays exactly.
  - [ ] The owner has played a duel online.

### 6. More co-op modes

Gauntlet and boss fights once targeting is checked for every boss. Adventure after cinematics PR 8, with the
Source's void run for two players (each player's lane, fall and rescue).

### Not planned

Three or four players, matchmaking with strangers, ranked play, voice, and a portal invite button. Each
comes back as its own plan once co-op and Duel are played.

## Names and homes

- **Names:** the player-facing names are **Co-op** and **Duel**. They go into
  `config/terminology-registry.json` in step 2. One room screen serves both.
- **Code homes:**
  - game rules stay in `src/gameplay`;
  - the room, relay client and lockstep code go in one new folder, `src/online/`, added to
    `docs/ARCHITECTURE.md` and the layer config in step 3.
- **Not built on:** `experiments/coop-lab.html`, the WebRTC experiment. It stays as history.

## Scope

- **Changes:** `src/gameplay`, `src/simulation`, `src/domain`, `src/replay`, `src/app`, `src/presentation`,
  a new `src/online/`, their tests, and this plan.
- **Does not change:** the tick rate (120), solo behaviour, the replay record's meaning for solo runs,
  Firebase rules or data, or production hosting. The relay is the one new service and follows the
  permanent $0 hosting constraint.

## Checks

- **While iterating:** `pnpm test:related`, `pnpm test:determinism`, and the per-weapon replay parity
  check.
- **Before each pull request:** the gates from `.agents/skills/tear-change-gate`.
- **Could not run here:** two real machines over the internet in step 3. The owner plays with a friend,
  and records from both machines are compared.

## Log

- 2026-12-03 Plan written by the lead from the code on main `0005ad0f`; approved by the owner the same day.
- 2026-12-03 Step 1, math: `GameMath` and the `tear/exact-math` lint rule; ruleset v26 (#436).
- 2026-12-03 Step 1, cross-engine check and window size; step 1 done.
- 2026-12-04 Step 2, PR 4 split into 4a (enemies, bosses and their shots) and 4b (stage objects); the void run moves to step 6. No per-definition targeting field until an enemy needs one.
- 2026-12-04 Step 2, PR 4b: stage objects take every player; the snare names the player it marked.
- 2026-12-11 Step 2 acceptance: verify all 25 ordered weapon pairings, including matching weapons;
  preserve the active controller when a second connects; confirm local play with keyboard and controller.
  Score, combo and the end-of-run coin award stay shared. A per-player results breakdown is a follow-up.
- 2026-12-12 Step 3b, online stabilization, added after the owner's playtest. S1: the clock keeps the time a tick waits for
  the teammate's input, so a large or fullscreen window no longer slows the match.
