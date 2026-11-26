# Design

Map the V2.4.2 Promise `prompt`, `experimental.idle`, `experimental.model.resolve`, `execute.before` and `execute.after` hooks at commit `fc31a485317970bcf6be7b431a9830aaef875731`. The callback receives a detached snapshot of selected fields; no native hook object or tool definition escapes. Prompt/idle payloads are opaque snapshots and the consumer owns interpretation. The callback is synchronous and must only enqueue; callback failures are isolated and diagnostic messages contain no observed payload. Registrations are rolled back and disposed in reverse order. The binding factory exposes the host location/project directory and workspace identity, not a global root guarantee. Existing capability shapes and admission semantics remain unchanged. No persistent state.

Real V2.4.2 loader and Windows verification remain required before release.
