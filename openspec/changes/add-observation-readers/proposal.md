## Why
Live OpenCode 2.4.2 measurements confirm read-only tool/MCP catalogs and a VCS working diff. Consumers need these without directly accessing host-specific domains.

## What Changes
- Add opt-in `tool-catalog` and `vcs-diff` controllers for V2; V1 is unsupported.
- Project exact, unambiguous catalog identities and observed working diff fields. No Session Snapshot or replay capability is claimed.

## Capabilities

### New Capabilities
- New: `observation-readers`

## Impact
Additive public types and V2 factory context. Existing consumers do not request or invoke the readers. No persistence or consumer policy in OVA.
