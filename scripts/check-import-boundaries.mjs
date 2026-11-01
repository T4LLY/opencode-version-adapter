import { fileURLToPath } from "node:url"
import { checkBoundaries } from "./lib/import-boundaries.mjs"

// OVA is a version-compatibility adapter only. It must not know its consumers
// (Demand, WASIX) and must not own persistent state, locks or admission policy.
await checkBoundaries(fileURLToPath(new URL("..", import.meta.url)), [
  {
    name: "no consumer packages",
    directory: "src",
    forbidSpecifiers: [/^@t4lly\/(?!opencode-version-adapter)/, /^demand-runtime(\/|$)/, /^wasix-isolate(\/|$)/],
    reason: "OVA must not depend on its consumers or their contracts",
  },
  {
    name: "no persistent state",
    directory: "src",
    forbidSpecifiers: [/^node:sqlite$/],
    // opencode-v2-offline.ts only opens OpenCode's own database read-only per Host version.
    allow: [
      "src/startup/opencode-v2-offline.ts",
      // Known violation, removed when Phase 4 moves the startup lock out of OVA.
      "src/startup/sqlite-startup-lock.ts",
    ],
    reason: "OVA must not own databases, locks or other persistent state",
  },
  {
    name: "no admission policy modules",
    directory: "src",
    // The policy modules themselves are deleted in Phase 4.
    exclude: [
      "src/startup/preflight.ts", "src/startup/real-authorities.ts",
      "src/startup/wasix-offline.ts", "src/startup/sqlite-startup-lock.ts",
    ],
    forbidSpecifiers: [/(^|\/)(preflight|real-authorities|wasix-offline|sqlite-startup-lock)\.js$/],
    // Known violations: index.ts re-exports the policy and the offline reader
    // borrows preflight types; both are fixed in Phase 4.
    allow: ["src/index.ts", "src/startup/opencode-v2-offline.ts"],
    reason: "startup admission policy belongs to demand-runtime/opencode",
  },
])
