# Tasks

## 1. Establish the initial capability inventory

- [x] 1.1 Trace the four reference consumers (FOA, demand-runtime, opencode-agents-feed, and opencode-skill-usage) and record their actually used OpenCode surfaces from the supplied source snapshots.
- [x] 1.2 Trace the corresponding server behavior in OpenCode `v1.18.30` and `v2.0.3`, including execution timing, payload meaning, lifecycle, cleanup ownership, and unsupported surfaces.
- [x] 1.3 Inspect `oh-my-opencode-slim` `v2.2.19` (`27d3658`) and classify reusable generic bridge mechanisms separately from application-specific behavior; record license/provenance requirements.
- [x] 1.4 Update `design.md` and `specs/version-adaptation/spec.md` with only the evidence-backed initial capability matrix, keeping unresolved TUI v2 semantics explicitly unclaimed.
- [x] 1.5 Run `openspec validate initialize-opencode-version-adapter --type change --strict` and resolve any validation error before Phase 1.

## 2. Define the minimum shared contract

- [x] 2.1 Define the smallest shared types required by the approved capability set; verify no unused OpenCode API surface is exposed.
- [x] 2.2 Define explicit native, emulated, and unsupported support metadata for each implemented capability; verify required unsupported capabilities are representable before adapter setup.
- [x] 2.3 Add contract tests for the shared observable semantics; verify the same suite can be run against each adapter that claims support.
- [x] 2.4 Establish the initial module boundaries from `design.md`; verify `contract/` does not import generation adapters, v1/v2 adapters do not import each other, and generation `adapter.ts` files contain composition rather than detailed capability mappings.
- [x] 2.5 Define lifecycle ownership for setup success, partial setup rollback, and idempotent disposal; verify lifecycle tests cover all three cases before runtime integration.
- [x] 2.6 Define stable adapter error categories for unsupported capability, initialization failure, and invalid host context; verify generation-specific failures can be retained as diagnostic causes without becoming consumer contracts.
- [x] 2.7 Define the documented public export boundary; verify consumers and shared contract tests do not depend on `internal/` or generation implementation paths, while repository-internal `tests/v1/` and `tests/v2/` may white-box test their matching generation internals without making them public exports.
- [x] 2.8 Promote the dual-generation server plugin factory and all generation-independent types required by its options to the package root; add npm/ESM build metadata and verify compiled output is directly importable without an `internal/` consumer import.

## 3. Establish the OpenCode v1 baseline

- [x] 3.1 Implement only the v1 mappings required by the approved capability set; verify existing FOA behavior remains unchanged in v1-focused tests.
- [x] 3.2 Evaluate `opencode-plugin-compat` only for required v1 behavior and use it only where its semantics match; verify no dependency is added solely for unused API coverage.
- [x] 3.3 Promote the Workspace creation source context required by wasix-isolate into the shared contract; map v1 plugin `directory`/`worktree` and optional native `from` without exposing unused create-time environment values or fabricating a missing source Workspace.
- [x] 3.4 Add the host `workspace-creation` capability required by wasix-isolate; expose a generation-independent `WorkspaceCreator`, emulate the pinned v1 route through the configured SDK transport, classify v2.0.3 unsupported, and verify unsupported generations fail before consumer binding construction.
- [x] 3.5 Extend `WorkspaceCreator` with canonical host Workspace removal and make v1 create failure-atomic at the host-record boundary by targeting the same generation-local Workspace id for rollback; use only the verified v1 DELETE route, preserve v2.0.3 as unsupported, and add create/remove/rollback failure coverage.
- [x] 3.6 Add the separate `root-session-creation` capability required by wasix-isolate; use the pinned v1 generated Session create API with canonical Workspace routing, require a parentless/matching response, classify v2.0.3 unsupported, and add host-controller plus fail-closed coverage.
- [x] 3.7 Reclassify OpenCode v1.18.30 `root-session-creation` as unsupported for required use because fresh-Workspace cold Instance bootstrap can hang before Session creation completes; make capability preflight reject it without retry/warming/internal-route workarounds, and preserve the shared controller contract for a future generation that can satisfy completion-or-fail-closed semantics.

## 4. Implement the OpenCode v2 adapter

- [x] 4.1 Review the current `oh-my-opencode-slim` v2 bridge and identify generic versus application-specific components; verify reused code is license-compatible, required notices are retained, and source project/path/revision provenance is recorded.
- [x] 4.2 Implement only the generic v2 mappings required by the approved capability set; verify no oh-my-opencode-slim-specific orchestration, background jobs, prompts, or policy is included.
- [x] 4.3 Add v2 adapter tests for each claimed native or emulated capability; verify unsupported required capabilities fail explicitly.
- [x] 4.4 Before adding each new capability mapping, review responsibility concentration against `design.md`; split capability mapping, lifecycle ownership, or shim responsibilities before implementation when a module is becoming a catch-all or approaches approximately 600 LOC.
- [x] 4.5 Specify the optional structured adapter-diagnostic boundary and set semantics for `requiredCapabilities` before changing production code; verify diagnostics are not promoted to a required capability and duplicate declarations are defined as recoverable.
- [x] 4.6 Implement the public diagnostic reporter contract and integration-boundary delegation; verify missing or failing reporters do not change otherwise-valid setup behavior and no implicit `console` fallback is introduced.
- [x] 4.7 Normalize duplicate required-capability ids before support validation, dependency ordering, and installation; emit `duplicate-required-capability` warnings when a reporter is available and add regression coverage proving each distinct capability installs once.
- [x] 4.8 Split generation integration composition into the six documented OpenCode domains (`lifecycle`, `event`, `session`, `tool`, `agent`, `workspace`); keep all six files present per generation, preserve established setup/hook behavior, and leave unsupported domain placeholders empty.
- [x] 4.9 Add the wasix-isolate V2 migration contracts: `location-session-creation` and `worktree-registration`; keep legacy v1 Workspace contracts separate and classify the new capabilities unsupported on v1.
- [x] 4.10 Map OpenCode v2 location Session creation through `session.create({ location: { directory } })`, require a parentless response, and expose the host-resolved location without sending an initial prompt or choosing Agent/model policy.
- [x] 4.11 Map OpenCode v2 Worktree strategy registration through `worktree.transform`, forward operation cancellation, preserve the consumer-selected actual directory, and extend `session-inspection` through v2 `session.get()` location metadata.

## 5. Verify real runtime compatibility

- [ ] 5.1 Run a minimal load smoke test against each supported OpenCode generation; verify the package is selected without consumer-side version branching.
- [ ] 5.2 Run capability conformance tests against actual OpenCode runtimes where practical; verify runtime behavior rather than compilation alone.
- [ ] 5.3 Validate the server reference consumers without duplicating their business logic; verify unsupported requirements fail explicitly rather than being hidden by partial compatibility.

## 6. Establish the capability extension workflow

- [ ] 6.1 Document the repeatable sequence for adding a capability: consumer requirement, source inspection, OpenSpec update, semantic tests, adapter implementation, and runtime verification.
- [ ] 6.2 Verify the workflow rejects speculative API additions that have no current consumer requirement.

## 7. Archive the initial specification

- [ ] 7.1 Reconcile any implementation discoveries back into the proposal, design, and capability spec; verify no unimplemented behavior is still claimed as supported.
- [ ] 7.2 Run strict OpenSpec validation and archive the completed change so `version-adaptation` becomes the current source-of-truth spec.

## 8. Migrate direct OpenCode consumer boundaries

- [x] 8.1 Specify and implement asynchronous binding construction without moving consumer initialization into the adapter.
- [x] 8.2 Add the read-only `session-inspection` capability for the verified v1.18.30 SDK lookup and fail closed on unverified generations.
- [x] 8.3 Add consumer-neutral custom-tool registration for a generation-independent scalar argument subset and preserve OpenCode v1.18.30 execution context, metadata, permission, and result semantics.
- [x] 8.4 Preserve tool and call identity in the shared before-tool execution contract for both existing hook mappings.
- [ ] 8.5 Validate migrated wasix-isolate and demand-runtime consumers without direct `@opencode-ai/plugin` production dependencies.
- [x] 8.6 Add direct `session-topology` host control for v1 Session parent/children reads and fail closed on unverified generations.
- [x] 8.7 Add the async-watch-required v2 custom-tool mapping and `session-notification-delivery` host controller; preserve the known v1 busy-steer wake race explicitly, expose v2 durable steer/queue, and keep queue absent where no equivalent host primitive exists.
