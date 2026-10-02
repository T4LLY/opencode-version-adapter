# Initialize OpenCode Version Adapter

## Why

OpenCode plugin API generations expose different integration contracts, which otherwise forces consumer plugins to duplicate version-specific code or embed version checks throughout their business logic. A narrow compatibility package is needed so actual consumer plugins can use only the cross-version capabilities they require while keeping OpenCode version churn behind one boundary.

## What Changes

- Introduce `@t4lly/opencode-version-adapter` as an OpenCode-specific compatibility boundary.
- Define compatibility per capability rather than claiming complete support for an OpenCode generation.
- Require capabilities to be added incrementally from real consumer requirements instead of mirroring the full OpenCode plugin API.
- Require unsupported mandatory capabilities to fail explicitly rather than degrade silently.
- Define an optional, structured adapter-diagnostic boundary for recoverable compatibility conditions without turning diagnostics into a required capability.
- Treat `requiredCapabilities` as a set-semantic declaration: duplicate ids are diagnosed when possible, deduplicated, and installed only once.
- Establish OpenCode v1 and OpenCode v2 as the initial generations, while allowing later generations to be added without rewriting consumer business logic.
- Derive the initial capability inventory from four real reference consumers: Folder-Oriented Agents (FOA), demand-runtime, opencode-agents-feed, and opencode-skill-usage.
- Extend the existing `workspace-creation` host-control capability only as required by wasix-isolate to expose canonical host Workspace rollback/removal without absorbing consumer backing-workspace policy.
- Add a separate `root-session-creation` host-control capability for wasix-isolate to start one parentless Session in an already-created canonical Workspace without exposing generation-specific Session routing.
- Add a separate `location-session-creation` host-control capability for the OpenCode v2 migration path so wasix-isolate can start a parentless Session at a concrete local directory without reusing v1 Workspace identity semantics.
- Add `worktree-registration` for consumer-owned local Worktree strategies and extend existing `session-inspection` to the verified OpenCode v2 Session location surface.

## Capabilities

### New Capabilities

- `version-adaptation`: Provides a stable, capability-driven compatibility contract across supported OpenCode plugin API generations.

### Modified Capabilities

None.

## Impact

- Adds the initial OpenSpec project configuration and planning artifacts for the new package.
- Establishes the compatibility contract that future implementation changes must follow.
- Includes the production compatibility boundary, generation adapters, tests, and package metadata described by this change.
- Records the first evidence-backed cross-generation capability classifications and keeps unsupported behavior explicit.
- Future capability requirements will extend the `version-adaptation` specification only when required by real consumers.
