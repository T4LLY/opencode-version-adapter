# Usage Guidelines

`opencode-version-adapter` is the OpenCode compatibility boundary. Consumers may use its normalized contract or opt into native generation-specific integration when the shared contract does not fit.

## Server entrypoint

Install `opencode-version-adapter` and import from the package root. Do not import `src/`, `internal/`, or generation adapter paths.

A server consumer normally default-exports the result of `createOpenCodeServerPlugin`, declares only the capabilities it actually requires, and supplies generation-independent bindings for those capabilities. The same returned module exposes the v1 `server` shape and v2 `setup` shape; consumer code does not choose between them.

Ordinary bindings retain the normalized contract. When that contract cannot represent a native feature, prefer native context access over extending the shared abstraction.

### Native context access (0.5.7)

An integration can opt into the original host context with `nativeContext: true` and
`createBindings`. Use the official SDK types for the OpenCode releases that the
consumer actually targets (e.g. V1.18.30 and V2.4.4):

```typescript
import type { PluginInput } from "@opencode-ai/plugin";
import type { Plugin } from "@opencode/plugin";
import { createOpenCodeServerPlugin } from "@t4lly/opencode-version-adapter";

export default createOpenCodeServerPlugin<PluginInput, Plugin.Context>({
  id: "example",
  nativeContext: true,
  requiredCapabilities: [],
  createBindings({ native, options }) {
    if (native.generation === "v1") {
      const client = native.context.client;
      // Use the V1 SDK in V1-specific integration.
      void client;
    } else {
      const tool = native.context.tool;
      // Use the V2 SDK in V2-specific integration.
      void tool;
    }
    void options;
    return {};
  },
});
```

Install the appropriate SDKs in the consumer if using their types. OVA neither
pins nor loads them. Without explicit type arguments both contexts are `unknown`.
The type parameters are a consumer assertion of the targeted SDK contract, not a
runtime check that the installed host implements that contract. The discriminant
is selected by the host's loader; `native.context` is its exact original object.
Legacy factories and static bindings are unchanged and receive no native field.

Keep generation-specific code in the consumer's integration modules. Native APIs
are not OVA capabilities: consumers must check host compatibility and own their
registrations, errors, cleanup and failure rollback. Do not register the same
operation both natively and through a required shared capability. The binding
factory runs before adapter-owned capability registration; do not perform
irreversible native side effects there before handling possible setup failures.
V1 still returns hooks through the existing loader path; native context access
does not add a new V1 hook-return or merge mechanism. Existing shared capabilities can coexist with native integration. The required
capability list is still common to both loader entrypoints; selecting different
required capabilities per generation or merging V1 native hooks is not part of
this change.


## V2 tool namespaces

`createOpenCodeServerPlugin` accepts optional `v2ToolNamespace: { name, description }`
when `customToolRegistration` is used. For example, supplying
`{ name: "resource", description: "Resource operations" }` makes the V2 host
register `store` under the effective name `resource_store` while the V1 server
continues to expose `store`. Leaving the option out preserves previous names
on both generations.

OVA passes the namespace to native `ToolEditor.namespace()` and tool
`options.namespace`. It explicitly uses `codemode: false` so adding a namespace
does not move existing directly visible tools into Code Mode. V2 hosts without
`ToolEditor.namespace()` fail closed when the option is provided. Tools with
identical effective names can still override one another according to the
native host's registration ordering; a namespace is not an isolation boundary.

### Explicit exposure per activation (0.5.6)

For a consumer that chooses its tool map in `createBindings({ options })`, return
`customToolExposure: { codemode: false }` alongside `customToolRegistration` for
explicit unnamespaced Direct Mode, or return
`customToolExposure: { codemode: true, namespace: { name: "resource", description: "Resource operations" } }`
for native V2 Code Mode. Do not combine it with `v2ToolNamespace`. V1 rejects
an explicit Code Mode request. V1 ignores the namespace in direct mode.

The host still decides model visibility; for example, OpenCode 2.4.4 may expose
Code Mode tools directly when Code Mode is disabled or the host keeps a tool
direct. OVA does not change host settings or permissions. The consumer chooses
its own map and validates its plugin options; OVA does not interpret `options`.

A tool definition may set `strictArguments: true` to validate the received
input against its declared scalar fields before invoking its handler. V2 also
uses a strict native object schema. V1 controls only the input passed by the
host, not the host-owned outer object schema or any earlier provider filtering.
Existing tool definitions retain their previous behavior if this flag is omitted.

## Generation boundaries

Do not branch on OpenCode v1/v2 behavior in normal consumer code when the adapter already owns that difference.

Use the opt-in native context for native-only features or where adapting would lose semantics. Extend the shared capability contract only for demonstrated equivalent behavior that benefits multiple consumers.

Do not treat OpenCode SDK types as the shared consumer contract. Keep native SDK response envelopes and other host-specific shapes inside the chosen generation-specific integration boundary, whether that boundary is in OVA or in the consumer.

## Required capabilities

`requiredCapabilities` declares behavior that must be available for setup to succeed. Only declare capabilities whose absence should prevent the consumer from operating correctly.

Capability requirements are set-like. Duplicate capability ids are tolerated, reported through diagnostics when available, and installed only once.

Do not use required capabilities as a list of optional features. Unsupported required capabilities are expected to fail closed rather than silently degrade into unrelated fallback behavior.

## Diagnostics

Connecting a `DiagnosticReporter` is strongly recommended for production and integration use. Tests and small local tools may omit it when diagnostics are not useful.

The adapter does not implicitly fall back to `console.warn` or `console.error` when no reporter is provided.

Treat diagnostic severities as follows:

- `warning` describes a recoverable condition where the adapter can continue with defined behavior.
- `error` describes a condition where an adapter subsystem can no longer continue its intended work, even if the overall host remains alive.

Diagnostic delivery is best-effort. A diagnostic reporter must not become a new source of failure for the operation being reported.

## Lifecycle

The component that successfully sets up an adapter owns the returned handle and is responsible for disposing it during shutdown, reload, or replacement.

Do not rely on process termination as cleanup. Disposal may release host registrations, transforms, subscriptions, or other resources owned by the adapter.

Repeated disposal is safe, but normal ownership should remain simple: one owner should manage the handle and dispose it when that ownership ends.

Cleanup errors should be observed rather than silently discarded.

## Host-event callbacks

Keep host-event delivery callbacks short and non-blocking where practical.

If event handling requires expensive, long-running, or independently retryable work, hand the event to a consumer-owned queue and return from the callback promptly.

When a callback receives an `AbortSignal`:

- observe the signal;
- stop cancellable work when it becomes aborted;
- do not intentionally continue new side effects after cancellation;
- do not use a never-settling callback as a way to retain ownership after disposal.

Cancellation is cooperative. The adapter can signal cancellation but cannot forcibly terminate arbitrary consumer code that ignores the signal.

## Session notification delivery

Consumers that require model-visible asynchronous completion delivery should request `CAPABILITIES.sessionNotificationDelivery` and use `createBindings` to receive `sessionNotificationDelivery`.

`steer()` exists on both supported generations. OpenCode v2.0.3 uses the durable Session inbox and reports `busySteer === "guaranteed"`. OpenCode v1.18.30 maps steering to `session.promptAsync`; it wakes an idle Session, but upstream busy-Session wake timing is not reliable, so the controller reports `busySteer === "best-effort"`. Treat that as a known v1 host limitation rather than assuming v2 semantics.

`queue()` is present only when the active generation exposes verified queue admission. At the pinned baseline this means v2.0.3. Do not emulate missing queue semantics by silently treating them as steer.

## Observation and admission control

`sessionAgentModelObservation` observes an attempted model-request identity at the adapter boundary. It does not mean that the request passed admission control or reached the provider.

`modelRequestGate` controls whether the request may continue. A request rejected by the gate may already have been observed.

Telemetry and downstream state should therefore distinguish an attempted request from a successfully admitted or executed request.

## Host data and normalized data

Consume normalized adapter values rather than interpreting OpenCode host payloads directly.

For example, generation-specific SDK response envelopes are an implementation detail of the OpenCode-facing adapter and should not be propagated into application domain types.

If the upstream OpenCode API changes shape, update and verify the adapter boundary instead of adding host-shape handling throughout consumers.

## Version support

Do not assume that an unknown OpenCode release behaves like the latest supported release.

New generation or version support should be based on the relevant upstream source/API contract and practical runtime verification. Unsupported required behavior should fail closed until compatibility is established.

## OpenCode V2 offline SQLite evidence

`createOpenCodeV2OfflineReaders({ databasePath, projectId, sourceDirectory })`
opens the OpenCode V2 database **read-only** and exposes
`inspectInterruptedSessions()` and `readPersistedHostWorktrees()`.
It recognizes the `worktree` and earlier `project_directory` saved inventory
tables, checking that both agree if both exist; it also checks the project
identity and canonical source path. Session inspection checks **all root Sessions
across projects**, not just the selected Worktree, because service-mode restart
can resume any suspended Session. A missing or unsupported Session schema
returns `unknown`, not `none`. Database access failures and inventory mismatch
throw. No database is created, migrated or modified.

```ts
import { createOpenCodeV2OfflineReaders } from "@t4lly/opencode-version-adapter";

const saved = createOpenCodeV2OfflineReaders({
  databasePath: "/absolute/path/to/opencode.db",
  projectId: "verified-project-id",
  sourceDirectory: "/canonical/project/source",
});
// Only while OpenCode is STOPPED:
const interrupted = await saved.inspectInterruptedSessions(); // "none" | "present" | "unknown"
const worktrees = await saved.readPersistedHostWorktrees();   // [{ directory, strategy }]
```

Requires a Node.js runtime providing `node:sqlite` (Node 22.5+; Node 24
recommended). The SQLite implementation loads lazily so regular OVA imports
continue to support Node 20. These are **offline data readers only**: they do
not detect running processes, acquire a cross-process lock or block alternate
OpenCode launchers, and they make no admission decision. Startup admission is
the consumer's responsibility (for Demand: `demand-runtime/opencode`). The database schema is
OpenCode-internal and may change; unsupported versions fail closed.


## V2 observation readers

`toolCatalog` and `vcsDiff` are opt-in V2 read-only controller capabilities. A factory receives `toolCatalog.mcpTools()` and `vcsDiff.working()` only when it declares the corresponding capability. These capabilities guarantee the reader interface, not successful host I/O: missing methods, invalid results and timeouts reject individual reads. V1 rejects the required capability. Catalog results are identity evidence from the observed list, not proof of ownership when a custom namespace collides. Working diffs are host observations, not Session/Snapshot deltas. Consumers own attribution and persistence. Existing consumers are unchanged.
