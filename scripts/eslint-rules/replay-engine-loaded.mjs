/**
 * `tear/replay-engine-loaded`: release code never calls `replayEngine.loaded()`. The engine is fetched
 * on first use (src/replay/replay-engine.ts), so a synchronous call could run before it has loaded and
 * throw; release code awaits `replayEngine.ensure()` instead.
 *
 * Two TearBench modules may call it: the tutorial gold generator and the live-detached parity
 * matrix. They run only under vitest (the build's tutorial gold check and unit tests), where the slot is
 * the eager engine (tests/support/replay-engine-eager.ts), and no release code may import them: both are
 * in the `release.developer-only` role (config/architecture-roles.json), so the architecture gate fails
 * on a static import from release code and a release build fails if either reaches a bundle.
 *
 * The rule catches `replayEngine.loaded`, `replayEngine["loaded"]` and `const { loaded } = replayEngine`.
 */
export const REPLAY_ENGINE_USERS = Object.freeze([
  "/src/replay/replay-engine.ts",
  "/src/tearbench/live-detached-parity-matrix.ts",
  "/src/tearbench/tutorial-gold-generation.ts",
]);

const isEngine = (node) => node?.type === "Identifier" && node.name === "replayEngine";
const isLoadedKey = (node, computed) =>
  computed
    ? node?.type === "Literal" && node.value === "loaded"
    : node?.type === "Identifier" && node.name === "loaded";

export const replayEngineLoaded = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      onlyCapsuleModules:
        "replayEngine.loaded() can run before the engine has loaded; await replayEngine.ensure() here instead.",
    },
  },
  create(context) {
    const file = context.filename.replaceAll("\\", "/");
    if (REPLAY_ENGINE_USERS.some((owner) => file.endsWith(owner))) return {};
    return {
      MemberExpression(node) {
        if (isEngine(node.object) && isLoadedKey(node.property, node.computed))
          context.report({ node, messageId: "onlyCapsuleModules" });
      },
      VariableDeclarator(node) {
        if (!isEngine(node.init) || node.id.type !== "ObjectPattern") return;
        for (const property of node.id.properties)
          if (property.type === "Property" && isLoadedKey(property.key, property.computed))
            context.report({ node: property, messageId: "onlyCapsuleModules" });
      },
    };
  },
};
