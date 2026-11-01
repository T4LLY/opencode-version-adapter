# Design

Capture the optional plugin permission.assert function at the existing V2 custom-tool registration boundary. Construct each normalized callback with the actual tool execution sessionID and agent. Map permission to action, patterns to resources, always to save, and metadata without lossy cloning or synthetic approval. Preserve receiver binding and reject malformed available channels rather than claiming approval.

The native API's normal policy evaluation may auto-allow a request. This bridge is not fresh one-shot confirmation, and save omission does not override saved/configured allow. Consumer automatic Native fallback must not depend on this bridge as proof of a fresh prompt.

Source changes belong in the existing V2 capability implementation; contract fields and V1 code need no new abstraction. Tests capture ToolEditor.add and execute the resulting native tool with a setup-level permission stub. Test translation, channel absence, receiver binding, denial, correction, unknown failure, and per-call session identity. Integration verification uses a locally packed adapter in an isolated temporary installation; do not substitute fabricated per-tool permission methods for the native route.

Primary mapping: OpenCode v2.1.4 at 68bc26b7da1990ce10ffecfbc1e09eb13aa5d824, packages/plugin/src/permission.ts and packages/core/src/plugin/host.ts. Permission.BlockedError and Permission.CorrectedError may be wrapped as Tool.Error by the native Host and must not be confused with transport or setup failure. Exact denial translation must be verified against the pinned native shapes.
