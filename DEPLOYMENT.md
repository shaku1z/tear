# Deployment

Tear's canonical standalone host is **Cloudflare Workers Static Assets**. The checked-in source tree is never deployed directly: Vite generates a content-hashed standalone artifact in `dist/standalone`, and Wrangler uploads only that directory.

## Prerequisites

- Node.js 24 or newer
- pnpm 11.15.0 through Corepack
- No Cloudflare login for local work: the Wrangler dry run below needs none. Publishing credentials are GitHub Actions secrets used only by the deploy workflows, which run in the protected `Production` and `Preview` environments.

Install exactly the locked dependency graph:

```powershell
pnpm install --frozen-lockfile
```

## Validate locally

The complete release gate type-checks, lints, tests, builds both targets, and runs the generated standalone artifact in Chrome:

```powershell
pnpm check
```

It runs once for the final release candidate. Every pull request is validated in CI by `pnpm check:functional`, which is the same gate without the controlled-host performance test. See `docs/RELEASE_AUTHORITY.md`.

For normal local development:

```powershell
pnpm dev
pnpm dev:crazygames
```

The dev server does not install a service worker. The CrazyGames dev target injects the SDK wrapper; its platform adapter remains capability-gated outside the portal.

## Preview the standalone artifact

```powershell
pnpm build:standalone
pnpm preview
```

The standalone artifact contains generated hashed JavaScript, fonts/icons, the web manifest, Cloudflare `_headers`, and the generated Workbox service worker. Cache keys derive from content; there is no manual version number to bump.

Validate Wrangler's upload without changing Cloudflare state:

```powershell
pnpm check:cloudflare
```

This same dry run is part of `pnpm check` and `pnpm check:functional`. It must report `dist/standalone` as the assets directory. Source, tests, plans, repository metadata and the CrazyGames build must not appear in its upload.

## Deploy

No local command publishes the game. `pnpm deploy` and `pnpm deploy:dry-run` only build `dist/standalone` and run the Wrangler dry run above. pnpm runs the `deploy` script even when you add `--help`.

The only publisher is the protected GitHub Actions workflow, described fully in `docs/RELEASE_AUTHORITY.md`:

1. Merge the change into protected `main` through a pull request.
2. Wait for the `Validate` run on that `main` commit to succeed. It uploads the built targets as `tear-release-targets-<sha>`, kept for 14 days.
3. Optionally run `Rehearse Cloudflare Release` with that Validate run ID. It publishes the same artifact to the separate `tear-preview` Worker, served at https://preview.tearblade.com (see Domains below).
4. Run `Deploy Cloudflare Production` with the Validate run ID and approve the protected `Production` environment. The workflow verifies and publishes the stored artifact; it does not rebuild.

The Worker name, current compatibility date, observability and the generated-assets boundary live in `wrangler.jsonc`. Cloudflare API tokens belong in GitHub Actions secrets, never in this repository or Wrangler variables.

## Domains

Each Worker is served from its own custom domain, attached to the Worker in the Cloudflare dashboard, not by the Wrangler configuration: the `tear` Worker at tearblade.com and the `tear-preview` Worker at https://preview.tearblade.com. Neither `wrangler.jsonc` nor `wrangler.preview.jsonc` has routes, and both set `workers_dev` to `false` (the preview also sets `preview_urls` to `false`), so the Worker's default Cloudflare subdomain and per-version preview addresses, which carry the account name, serve nothing. A test in `tests/unit/ci-workflow.test.mjs` pins that and fails on any tracked text that holds such an address.

Why no routes: with `workers_dev` off and a route in the configuration, Wrangler lists the zone's routes (`GET /zones/<zone>/workers/routes`) before every deploy. The preview token cannot read them, so every preview deploy after the first failed there (Rehearse Cloudflare Release run 44913103522, "No access to the specified resource"; the first deploy, run 44893747001, skipped the check because the default subdomain was still on). Attaching the domain once and leaving it out of the configuration needs no extra token permission.

If a domain is ever detached: in the Cloudflare dashboard open Workers & Pages, the Worker (`tear` or `tear-preview`), Settings, Domains & Routes, Add, Custom domain, and enter the host name. Nothing else changes; the next deploy keeps it.

## Rollback

Cloudflare retains deployment versions. Roll back through the Cloudflare dashboard or the current Wrangler versions/deployments commands after confirming the desired version. A source rollback should still be made as a normal Git revert so the repository remains the canonical release history.

## Online Endless relay

The relay is a separate Worker on **Workers Free**. Its rooms use SQLite-backed Durable Objects and
hibernating WebSockets. It keeps no database records and needs no separate account for players or
additional services. Workers Free caps usage, and Durable Object operations can fail at that cap.
Online match results save rewards and replays locally, with no automatic Firebase writes from the
match result.
Keep the relay on the Free plan with no payment method, paid add-ons, automatic upgrades or billable
fallbacks. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/),
[Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/),
[WebSocket hibernation](https://developers.cloudflare.com/durable-objects/best-practices/websockets/).

At 120 ticks per second, one room receives up to 240 input messages per second during play. At 20
incoming messages per metered Durable Object request, that is about 21,600 requests for 30 minutes
of continuous play, plus setup and state checks. The 100,000-request daily budget is shared across
the account. A dedicated account can fit roughly four such rooms a day at that rate, before other
traffic. The separate 13,000 GB-s daily allowance covers about 29 cumulative active room hours at
128 MB per room. Allowances reset at 00:00 UTC. These figures describe an invite-only pilot budget,
with availability dependent on traffic. Browser origin checks restrict which game sites can join,
and a private invite code identifies each room. Share the invite with the intended teammate.

If the provider refuses a connection, the lobby offers a manual retry. A socket that stops forwarding
messages closes after a short timeout and the game uses its normal interrupted-run replay path.
Solo and local co-op work without the relay. If the free plan or its limits stop meeting the plan's
`$0` requirement, disable the relay and remove `VITE_ONLINE_RELAY_URL` before the next build.

### Provision the hosted relay

1. In the [Cloudflare dashboard](https://dash.cloudflare.com/), create or select a dedicated account
   for the relay. In **Workers & Pages**, verify its plan is **Workers Free**. Verify in **Billing**
   that there is no payment method or paid service for the account. Stop if the account requires a
   paid plan or billing authorization.
2. Set up the account's default Workers HTTPS subdomain in **Workers & Pages**. Use a neutral
   public alias since the address is visible to clients. Copy that account's ID from the dashboard.
   The relay config enables this endpoint and leaves per-version preview addresses off. The
   game site's production and preview configurations are separate.
3. From the approved checkout with dependencies installed, sign in with Wrangler, select the
   verified Free account by ID, and dry-run the preview configuration. Replace the placeholder
   locally. Leave the ID and endpoint out of tracked text.

   ```powershell
   pnpm exec wrangler login
   $env:CLOUDFLARE_ACCOUNT_ID = "<verified-free-account-id>"
   pnpm exec wrangler deploy --config wrangler.online.jsonc --var "ALLOWED_ORIGINS:https://preview.tearblade.com" --dry-run
   ```

4. Run the same command without `--dry-run` to publish only the relay. In **Workers & Pages**,
   open **tear-endless-relay** and copy its HTTPS URL from the Worker overview. The deployment
   supplies the preview site's exact origin in place of the loopback defaults.
5. In [the game's GitHub repository](https://github.com/shaku1z/tear), go to **Settings** →
   **Secrets and variables** → **Actions** → **Variables**. Create the repository variable
   `VITE_ONLINE_RELAY_URL` with the copied HTTPS origin, with no path. This is a public endpoint
   used by the browser. Artifact verification reads this same value, so changing the variable
   requires a new **Validate** build before deployment. After protected merge, use the ensuing green **Validate** run on
   `main` with **Rehearse Cloudflare Release** to publish to game preview. Preview and production
   use the same artifact. Keep this build on preview for acceptance. Before a separately approved
   production rollout, redeploy the same relay with `ALLOWED_ORIGINS` set to both exact origins,
   `https://preview.tearblade.com,https://tearblade.com`.
6. On two separate machines, open the same game preview. The host selects **Play** → **Endless**
   → **Multiplayer** → **Create room** and copies the invite link or the code. The friend opens the
   link, in a new tab or in one where the game is already open, which joins the room, or types or
   pastes the code or the link into **Join room**. The host selects **Start Endless**.
   Start and finish the run. Each player downloads their record from **Profile** → **Replays**.
   Verify both exports locally against each other and report how input feels before a rollout.

### Update the hosted relay

Redeploy the relay when `src/online/wire.ts` or `src/online/relay-worker.ts` changes, from main, with the
same Free account and the step 3 command (no `--dry-run`). Its `ALLOWED_ORIGINS` names every game site that may
join: `https://preview.tearblade.com` while online play is on preview only, and both
`https://preview.tearblade.com,https://tearblade.com` before production serves a build with online play. A
production build whose site the relay does not name shows the room's "could not create a room" message.

A game works with a relay deployed before it. A message added after the first relay is optional: the relay lists
the optional messages it forwards when it pairs a room (`OPTIONAL_MESSAGES`), and a game sends one only to a
relay that lists it, because an older relay closes the room on a message it does not know. Until the relay is
redeployed, the newer features fall back. With an older relay:

- a paused teammate shows as "WAITING FOR" in place of "PAUSED BY" (`pause`);
- an online pause menu has no RESTART, and the room closes when a run ends, so the results offer RETRY on this
  device alone and MAIN MENU in place of RETRY together and LOBBY (`next`).

### Verify locally

For local verification, use two terminals from the game repository.

```powershell
pnpm exec wrangler dev --local --config wrangler.online.jsonc --ip 127.0.0.1 --port 8787
```

```powershell
$env:VITE_ONLINE_RELAY_URL = "ws://127.0.0.1:8787"
pnpm dev --host 127.0.0.1 --port 5173 --strictPort
```

For the built game, use the same variable with `pnpm build:test:standalone` or
`pnpm build:standalone` and serve that artifact on port 4173. The local relay config permits those
loopback game origins.

## Standalone data services

Firebase remains a standalone platform adapter for identity, leaderboards and shared replays. Its public web configuration is bundled only as non-secret client configuration; authorization continues to be enforced through Firebase Auth and Firestore rules. Cloudflare hosts the generated game files and does not replace those game services in this redesign.
