# Add optional V2 tool namespace

## Why

`agents-resource` exposes short tool names such as `store` and `get`.
V2 has native namespaces while V1 consumers must retain their established names.

## What changes

- Add an opt-in V2-only namespace to OVA's server plugin options and direct V2 adapter.
- Use the host native namespace registration and per-tool options.
- Keep tool execution directly available and preserve unconfigured registrations.
- Leave V1 names, shared tool definitions, and other capabilities unchanged.
