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
    // The V2 offline readers only open OpenCode's own database read-only per Host version.
    allow: ["src/adapters/v2/offline-readers.ts"],
    reason: "OVA must not own databases, locks or other persistent state",
  },
  {
    name: "no admission policy modules",
    directory: "src",
    forbidSpecifiers: [/(^|\/)startup\//],
    reason: "startup admission policy belongs to the consumer (for Demand: demand-runtime/opencode)",
  },
])
