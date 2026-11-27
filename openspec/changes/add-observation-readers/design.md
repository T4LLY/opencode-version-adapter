## Context
The measured 2.4.2 native surface returns arrays from `tool.list()`, `mcp.list()`, and `vcs.diff({mode:"working",context:3})`. The separate Session HTTP API is not a proven in-process plugin API.

## Decisions
Map exact unique tool IDs to unique MCP server names via `options.namespace`. Never guess from naming conventions. Project only file, patch, counts and status from working diffs; missing fields remain missing. Read failures reject the reader call, without affecting unrelated capabilities. Bound each call's wait to five seconds; the underlying host operation may continue because no cancellation contract was measured. Readers are supplied only to factories declaring the corresponding capabilities, and invoke no host methods at setup. V1 rejects these capabilities. No new external dependencies or HTTP/CLI fallback.

## Risks
Catalogs can change and working diffs are not atomic or session-specific. Scope and record persistence are consumer policy. Validate real V2 loader and host calls before declaring acceptance.
