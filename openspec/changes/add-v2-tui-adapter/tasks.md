## 1. Native feasibility
- [x] Observe app-slot registration, slash input, selection and server RPC on OpenCode 2.4.4; confirm Promise handler fix with successful alpha RPC.

## 2. Implementation
- [x] Define independent TUI contract and app-slot mapping; omit reload and restart.
- [x] Normalize native server RPC handlers to Promises without breaking consumers.
- [x] Cover command lifecycle, location guarding, selection and RPC contract with focused tests.
- [ ] Verify compiled OVA through the real external loader on OpenCode 2.4.4, including cancellation and unload; record actual evidence before claiming adapter runtime support.
- [ ] Run full CI and OpenSpec validation with declared dependencies and CLI installed.
