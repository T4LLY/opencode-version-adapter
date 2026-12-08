## Design
Expose an independent library subpath `@t4lly/opencode-version-adapter/tui`. A consumer exports its own default TUI definition. Native capability detection is not a support certification. Required missing operations fail before consumer setup. Collect commands in setup and publish one `app` slot only after successful setup. Its render callback creates a global keymap layer inside the host provider. Host scope owns layer removal; OVA owns the slot disposer, fences stale callbacks and aborts outstanding RPC calls. There is no setup-scope fallback.

The server RPC controller wraps every portable handler in an async function. Synchronous returns and throws become Promise resolutions and rejections; async handlers retain their semantics. No consumer signature change or retry.

A TUI caller may snapshot the current location and supply that snapshot when dispatching RPC after an interaction. If directory or workspaceID differs, refuse before dispatch. The connected client is read at dispatch; the consumer still owns session identity, result validation, server-side admission and authorization. Cancellation does not guarantee remote side effects are undone. No reload, restart, watcher or persistent state.

## Evidence
- OpenCode 2.4.4 native probe: app slot registered, raw slash input and selection reached RPC. Synchronous native handler returned `rpc.internal` after reaching `server-read`; async native handler produced the observed `RPC OK: alpha` toast. Setup registration, cancellation and the library wrapper on the installed runtime remain unverified.
- Public TUI API: https://opencode.ai/docs/build/plugins/cli/ (app slot, global keymap layer, selection); RPC contract: https://opencode.ai/docs/build/plugins/rpc/.
- See `probes/tui-native/` and `probes/tui-adapter/` for separate native and adapter-level runtime checks. No broader runtime support is claimed.
