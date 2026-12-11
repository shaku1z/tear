import { assertTutorialGoldFresh } from "./scripts/tutorial-gold-compatibility.mjs";
import { defineConfig, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { readSourceIdentitySync } from "./scripts/release-artifact.mjs";
import { applicationChunk } from "./scripts/application-chunks.mjs";
import {
  DEVELOPER_ONLY_ROLE,
  MOBILE_ONLY_ROLE,
  roleModulesInBundle,
  loadRoleMatcher,
} from "./scripts/release-developer-code.mjs";
import {
  buildTarget,
  resolveBuildMode,
  type BuildTargetDefinition as TargetDefinition,
  type BuildTargetName as TargetName,
} from "./scripts/build-targets.mjs";

function targetHtml(target: TargetDefinition): Plugin {
  return {
    name: "tear-target-html",
    transformIndexHtml: {
      order: "pre",
      handler(html) {
        const sdk = target.portalSdkScript === null ? "" : `<script src="${target.portalSdkScript}"></script>`;
        const targetHtml = target.serviceWorker
          ? // VitePWA owns the generated production manifest link. Removing the
            // template placeholder prevents duplicate links in production and a
            // dead manifest request while the PWA plugin is disabled in dev.
            html.replace(/\s*<link rel="manifest" href="\/manifest\.webmanifest" \/>\s*/, "\n")
          : html.replace(/\s*<!-- TEAR_STANDALONE_PWA_START -->[\s\S]*?<!-- TEAR_STANDALONE_PWA_END -->\s*/, "\n");
        // CrazyGames provides fullscreen and prohibits a custom control (its gameplay requirements).
        const withFullscreen = target.fullscreenButton
          ? targetHtml
          : targetHtml.replace(/\s*<button id="fs"[^>]*>[^<]*<\/button>\s*/u, "\n");
        return withFullscreen
          .replace("<!-- TEAR_PLATFORM_SDK -->", sdk)
          .replace(
            "<!-- TEAR_ENTRYPOINT -->",
            `<script type="module" src="/src/entrypoints/${target.entry}.ts"></script>`,
          );
      },
    },
  };
}

/**
 * The preview origin serves the test build of the same commit below this path, so
 * Boss Test, Enemy Test and the other engineering surfaces can be played with the
 * preview's own saves. Production never receives it (deploy-production verifies
 * a "standalone" artifact, which this is not).
 */
export const PREVIEW_DEV_BASE = "/dev/";
function headerRules(prefix: string): string[] {
  return [
    `${prefix}assets/*`,
    "  Cache-Control: public, max-age=31536000, immutable",
    "  X-Content-Type-Options: nosniff",
    "",
    `${prefix}index.html`,
    "  Cache-Control: public, max-age=0, must-revalidate",
    "  X-Content-Type-Options: nosniff",
    "  Referrer-Policy: strict-origin-when-cross-origin",
    "",
    `${prefix}build-info.json`,
    "  Cache-Control: public, max-age=0, must-revalidate",
    "  X-Content-Type-Options: nosniff",
    "",
  ];
}

function cloudflareHeaders(target: TargetDefinition, previewDev: boolean): Plugin {
  return {
    name: "tear-cloudflare-headers",
    generateBundle() {
      // Cloudflare reads only the root _headers; the release build's file covers
      // the dev path too, so the dev build emits none.
      if (!target.cloudflareHeaders || previewDev) return;
      this.emitFile({
        type: "asset",
        fileName: "_headers",
        source: [
          ...headerRules("/"),
          `${PREVIEW_DEV_BASE}*`,
          "  X-Robots-Tag: noindex",
          "",
          ...headerRules(PREVIEW_DEV_BASE),
        ].join("\n"),
      });
    },
  };
}

/** Marks the preview dev build so it is never mistaken for the game players get. */
function previewDevMarking(revision: string): Plugin {
  const label = `DEV · ${revision.slice(0, 8)}`;
  return {
    name: "tear-preview-dev-marking",
    transformIndexHtml(html) {
      return html
        .replace("</head>", '  <meta name="robots" content="noindex" />\n</head>')
        .replace(
          "</body>",
          `  <div id="tear-dev-tag" aria-hidden="true" style="position:fixed;left:8px;bottom:6px;z-index:2147483647;` +
            `pointer-events:none;font:600 11px/1 'IBM Plex Mono',monospace;letter-spacing:.06em;color:#ffd24a;opacity:.8">` +
            `${label}</div>\n</body>`,
        );
    },
  };
}

/**
 * Sends every dynamic import of a chunk through the chunk importer the entry point installs
 * (`createChunkImporter`, src/domain/lazy-module.ts), so a chunk whose fetch failed can be fetched again in a
 * browser that remembers failed imports. Before the importer is installed, a chunk is imported plainly.
 * Chunks name each other as `./<file>.js` in the built code; while this step runs, the hash in a file name is
 * still a placeholder (`!~{00b}~`) that the bundler fills in afterwards. The build fails if a finished chunk
 * still holds such an import, so a change in that form cannot leave an import without retries.
 */
const CHUNK_IMPORT = /\bimport\((`|")(\.\/[\w.!~{}-]+\.js)\1\)/gu;
/** The same pattern without `g`, whose `test` keeps no position between calls. */
const HOLDS_CHUNK_IMPORT = new RegExp(CHUNK_IMPORT.source, "u");
function retryableChunkImports(): Plugin {
  return {
    name: "tear-retryable-chunk-imports",
    enforce: "post",
    renderChunk(code) {
      if (!code.includes("import(")) return null;
      const rewritten = code.replace(
        CHUNK_IMPORT,
        (_match, _quote: string, file: string) =>
          `(globalThis.__TEAR_IMPORT_CHUNK__??(a=>import(a)))(new URL(${JSON.stringify(file)},import.meta.url).href)`,
      );
      return rewritten === code ? null : { code: rewritten, map: null };
    },
    generateBundle(_options, bundle) {
      for (const item of Object.values(bundle))
        if (item.type === "chunk") {
          const left = HOLDS_CHUNK_IMPORT.exec(item.code);
          if (left !== null)
            this.error(`${item.fileName} still imports a chunk without the chunk importer: ${left[0]}`);
        }
    },
  };
}

function targetDependencyBoundary(name: TargetName, target: TargetDefinition): Plugin {
  return {
    name: "tear-target-dependency-boundary",
    generateBundle(_options, bundle) {
      const forbidden = target.forbiddenModules;
      const moduleIds = Object.values(bundle)
        .flatMap((item) => (item.type === "chunk" ? Object.keys(item.modules) : []))
        .map((id) => id.replaceAll("\\", "/"));
      const violations = moduleIds.filter((id) => forbidden.some((part) => id.endsWith(part)));
      if (violations.length > 0) this.error(`${name} bundle crossed its platform boundary:\n${violations.join("\n")}`);
    },
  };
}

/** A release build fails when a module of `role` contributes code to one of its bundles. */
function roleBoundary(name: TargetName, role: string, what: string, remedy: string): Plugin {
  const inRole = loadRoleMatcher(role);
  return {
    name: `tear-${role.slice(1).replaceAll(".", "-")}-boundary`,
    generateBundle(_options, bundle) {
      const modules = Object.values(bundle).flatMap((item) =>
        item.type === "chunk"
          ? Object.entries(item.modules).map(([id, module]) => [id, module.renderedLength] as const)
          : [],
      );
      const found = roleModulesInBundle(modules, inRole);
      if (found.length > 0)
        this.error(
          `${name} release bundle contains ${what} (${role} in config/architecture-roles.json).\n${remedy}:\n` +
            found.join("\n"),
        );
    },
  };
}

/** A release build fails when developer-only code contributes to one of its bundles. */
function developerCodeBoundary(name: TargetName): Plugin {
  return roleBoundary(
    name,
    DEVELOPER_ONLY_ROLE,
    "developer-only code",
    "Load it through a dynamic import guarded by __TEAR_TEST_BUILD__ or __TEAR_ENGINEERING_SURFACES__",
  );
}

/** A release build of a target without mobile fails when mobile-only code contributes to a bundle. */
function mobileCodeBoundary(name: TargetName): Plugin {
  return roleBoundary(
    name,
    MOBILE_ONLY_ROLE,
    "mobile-only code",
    "Reach it only behind __TEAR_MOBILE__ (mobile is paused, plans/MOBILE_LATER.md). A top-level call " +
      "in the module, such as Object.freeze, keeps it in the bundle: mark the call /* @__PURE__ */",
  );
}

export default defineConfig(({ mode, command }) => {
  // A mode names a target or its test build; any other mode (vite dev, vitest) is the standalone game.
  const resolved = resolveBuildMode(mode);
  const target: TargetName = resolved?.name ?? "standalone";
  const testBuild = resolved?.testBuild ?? false;
  const definition = buildTarget(target);
  // The preview dev build is a target's second output (config/build-targets.json "previewDev").
  const previewDev = definition.previewDev !== null && process.env[definition.previewDev.env] === "1";
  if (previewDev && !testBuild) throw new Error("the preview dev build is a test build");
  // Test builds and `vite dev` keep the mobile modules so they stay buildable while mobile is paused.
  const mobile = definition.mobile || testBuild || command === "serve";
  const source = readSourceIdentitySync(process.cwd());
  // A build refuses tutorial gold that no longer matches the code; the dev server does not check.
  if (command === "build") assertTutorialGoldFresh();
  return {
    // Portals unpack an upload below a path they own, so their bundle assets are
    // relative instead of rooted at the host origin (config/build-targets.json).
    base: previewDev ? PREVIEW_DEV_BASE : definition.base,
    plugins: [
      targetHtml(definition),
      cloudflareHeaders(definition, previewDev),
      targetDependencyBoundary(target, definition),
      retryableChunkImports(),
      ...(testBuild ? [] : [developerCodeBoundary(target)]),
      ...(mobile ? [] : [mobileCodeBoundary(target)]),
      ...(previewDev ? [previewDevMarking(source.revision)] : []),
      ...(definition.serviceWorker
        ? [
            VitePWA({
              // The preview dev build installs no service worker of its own; the
              // preview's release worker leaves its path alone (denylist below).
              disable: previewDev,
              registerType: "prompt",
              injectRegister: null,
              manifest: {
                name: "TEAR: BLADE",
                short_name: "TEAR",
                description: "A momentum-blade survival game — cut clean, keep moving, chase the multiplier.",
                id: "/",
                start_url: "/?source=pwa",
                scope: "/",
                display: "fullscreen",
                orientation: "landscape",
                background_color: "#0a0b10",
                theme_color: "#0a0b10",
                categories: ["games", "entertainment"],
                icons: [
                  { src: "branding/icons/icon-192.png", sizes: "192x192", type: "image/png" },
                  { src: "branding/icons/icon-512.png", sizes: "512x512", type: "image/png" },
                  {
                    src: "branding/icons/icon-maskable-512.png",
                    sizes: "512x512",
                    type: "image/png",
                    purpose: "maskable",
                  },
                ],
              },
              workbox: {
                cleanupOutdatedCaches: true,
                clientsClaim: true,
                navigateFallback: "/index.html",
                // On the preview origin the dev build lives below this path; its pages
                // must reach the network, not the release build's cached index. So must
                // the static pages beside the game (public/privacy.html): they are not
                // precached (see globIgnores) and the game's index must not answer for them.
                navigateFallbackDenylist: [
                  new RegExp(`^${PREVIEW_DEV_BASE}`, "u"),
                  ...definition.staticPages.map((page) => new RegExp(`^/${page}(?:\\.html)?(?:[?#]|$)`, "u")),
                ],
                globPatterns: ["**/*.{html,js,css,woff2,png,webmanifest}"],
                // The tutorial corpus is fetched on demand (training preflight), not at
                // install: it is runtime-cached on first use so it then works offline.
                // The two large install icons are not needed to start the game: the browser
                // fetches them from the network when it installs the app.
                // Firebase (accounts, leaderboards, shared replays) needs the network anyway:
                // its on-demand SDK chunk is runtime-cached on first use, not precached.
                globIgnores: [
                  "**/node_modules/**/*",
                  "assets/tutorial-gold-reference-*.js",
                  "assets/tutorial-gold-corpus-*.js",
                  "assets/firebase-sdk-*.js",
                  // The room code is loaded only when opening or joining an online room.
                  "assets/live-online-run-*.js",
                  ...definition.staticPages.map((page) => `${page}.html`),
                  "branding/icons/icon-512.png",
                  "branding/icons/icon-maskable-512.png",
                ],
                runtimeCaching: [
                  {
                    // The corpus, the module that checks it and the code that reads it: three files per build.
                    urlPattern: /\/assets\/tutorial-gold-(?:reference|corpus)-[\w-]+\.js$/u,
                    handler: "CacheFirst",
                    options: { cacheName: "tear-tutorial-gold", expiration: { maxEntries: 6 } },
                  },
                  {
                    urlPattern: /\/assets\/firebase-sdk-[\w-]+\.js$/u,
                    handler: "CacheFirst",
                    options: { cacheName: "tear-firebase", expiration: { maxEntries: 6 } },
                  },
                ],
              },
            }),
          ]
        : []),
    ],
    define: {
      __TEAR_TEST_BUILD__: JSON.stringify(testBuild),
      // Engineering surfaces (research screens, Boss/Enemy Test, engineering
      // query routes and debug globals) exist only in test builds and `vite dev`.
      __TEAR_ENGINEERING_SURFACES__: JSON.stringify(testBuild || command === "serve"),
      __TEAR_MOBILE__: JSON.stringify(mobile),
      __TEAR_BUILD_REVISION__: JSON.stringify(source.revision),
      __TEAR_BUILD_SOURCE_STATE__: JSON.stringify(source.state),
      __TEAR_BUILD_SOURCE_FINGERPRINT__: JSON.stringify(source.fingerprint),
      __TEAR_BUILD_MODE__: JSON.stringify(mode),
      __TEAR_BUILD_TARGET__: JSON.stringify(target),
    },
    // Build outputs must not reload the preview or hold Windows staging folders open.
    server: { watch: { ignored: ["**/artifacts/**", "**/dist/**"] } },
    build: {
      outDir: testBuild ? `dist/test-${target}` : `dist/${target}`,
      emptyOutDir: true,
      sourcemap: false,
      target: "baseline-widely-available",
      reportCompressedSize: true,
      rollupOptions: {
        output: { manualChunks: applicationChunk },
      },
    },
  };
});
