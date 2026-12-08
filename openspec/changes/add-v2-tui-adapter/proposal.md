## Why
The native OpenCode 2.4.4 probe demonstrated app-slot command registration, selection and RPC round trips after requiring Promise-returning handlers. FOA needs these primitives, but restart and preset policy belong to the consumer.

## What Changes
- Add a separate opt-in V2 TUI adapter factory with capability detection, app-slot commands, selection, feedback, location snapshots and RPC calls.
- Normalize server RPC handlers to the native Promise contract without changing the portable consumer signature.
- Do not expose reload, restart, persistence or consumer-specific policy. Do not claim V1 or unverified V2 runtime compatibility.
