## Why
Agents Feed needs an optional server RPC endpoint for a V2 TUI without exposing a native host context or requiring RPC on V1.

## What Changes
- Add opt-in RPC registration and event publication through the server bindings factory.
- Keep V1 and V2 hosts without RPC functional.
- Own registration cleanup at the server plugin boundary.
