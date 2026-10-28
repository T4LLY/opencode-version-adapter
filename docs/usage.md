# Usage Guidelines

`opencode-version-adapter` is the OpenCode compatibility boundary. Consumers should depend on its normalized contract rather than OpenCode generation-specific behavior.

## Server entrypoint

Install `opencode-version-adapter` and import from the package root. Do not import `src/`, `internal/`, or generation adapter paths.

A server consumer normally default-exports the result of `createOpenCodeServerPlugin`, declares only the capabilities it actually requires, and supplies generation-independent bindings for those capabilities. The same returned module exposes the v1 `server` shape and v2 `setup` shape; consumer code does not choose between them.

The factory public types intentionally do not expose OpenCode v1/v2 native context types. If a required semantic value is missing from the normalized bindings, extend the adapter contract specification rather than reaching through to generation internals.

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

## Generation boundaries

Do not branch on OpenCode v1/v2 behavior in normal consumer code when the adapter already owns that difference.

If a required behavior differs by OpenCode generation, prefer extending the adapter contract instead of exposing generation-specific APIs to consumers.

Do not treat OpenCode SDK types as the shared consumer contract. SDK response envelopes and other host-specific shapes should remain behind the adapter boundary.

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

## External startup restore preflight (opt-in)

OpenCode V2's Session auto-resume is not blocked by plugin `setup()`; a server
plugin cannot supply a pre-process barrier. To opt into fail-closed startup,
launch OpenCode through OVA's `opencode-preflight` binary after `npm run build`.
This does **not** replace WASIX's post-start reconciliation or modify OpenCode.

The `--composition` module is explicitly trusted application code (absolute,
canonical `.mjs` path, no symlinks) exporting `startupPreflight`. It MUST supply:

- `withExclusiveStartup(run)`: cross-process launcher lock spanning inspection,
  restoration AND Host execution, and a guard against other launch paths;
- `inspectOfflineHost()`: `{process: "stopped"|"running"|"unknown", exclusive:
  boolean, interruptedSessions:"none"|"present"|"unknown"}`; must not start Host;
- `restore()`: call Demand persistent Worktree `prepare()` under the necessary
  Host quiescence guard and return `{id,sourceDirectory,directory,hasCheckpoint}`;
- `readPersistedHostWorktrees()`: trusted **offline**, project-scoped Host persisted inventory
  mapped to `{directory,strategy}` (not `operations.list()` on a running Host);
- `readPersistedIsolations()`: trusted **offline**, source-scoped WASIX records mapped to
  `{directory,backendId,lifecycle,visibility}`.

It also declares canonical `sourceDirectory`, `strategyId` and `backendId`.
`sourceDirectory` and every `directory` must use the same fully canonical path
spelling across all three providers. Unknown/offline-inaccessible inventory is
an error. For OpenCode V2, use `createOpenCodeV2OfflineReaders` for the
version-checked, read-only SQLite Host and Session evidence. Do not substitute
a fabricated snapshot of the last successful list.
Providers must reject stale or untrustworthy records.

### OpenCode V2 offline SQLite evidence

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
// Inside the trusted startup composition, with OpenCode STOPPED:
// inspectOfflineHost: async () => ({
//   process: await supervisor.getProcessState(),
//   exclusive: supervisor.exclusiveLaunchGuardHeld(),
//   interruptedSessions: await saved.inspectInterruptedSessions(),
// }),
// readPersistedHostWorktrees: () => saved.readPersistedHostWorktrees(),
```

Requires a Node.js runtime providing `node:sqlite` (Node 22.5+; Node 24
recommended). The SQLite implementation loads lazily so regular OVA imports
continue to support Node 20. These are **offline data readers only**: they do
not detect running processes, acquire a cross-process lock, restore Demand,
read WASIX metadata, or block alternate OpenCode launchers. The trusted
composition must still supply those authorities. The database schema is
OpenCode-internal and may change; unsupported versions fail closed.

Example commands (use a native executable, or `node` plus its actual entrypoint,
not a Windows `.cmd` wrapper):

```sh
opencode-preflight --composition /absolute/trusted-preflight.mjs --mode strict -- opencode serve
opencode-preflight --composition /absolute/trusted-preflight.mjs --mode restore-only
opencode-preflight --composition /absolute/trusted-preflight.mjs --mode allow-resume -- opencode serve
```

`strict` denies known interrupted Sessions as well as unknown status.
`allow-resume` is an explicit acceptance of **known** pending auto-resume and
MUST NOT be used as an automatic fallback. `restore-only` restores physical
Writers but never claims the Host is ready; it is suitable for manual repair.
The lock stays held while the child Host process runs, so the composition's
lock must not conflict with Demand's per-Writer lease.

A separate OpenCode service or Desktop process can bypass the preflight. For
this reason, true fail-closed behavior requires a controlled launch topology
and a reliable offline Host persistence reader. Without both, do not claim
complete safe automatic startup. OpenCode V1 uses different Workspace/Session
contracts; the Worktree-specific offline match described here is for V2.

### Real Demand/WASIX startup authorities (opt-in)

`createOpenCodeV2DemandWasixStartupAuthorities` wires the actual Demand
`createDemandPersistentWorktreeStrategy(...).prepare()` into the stopped-Host
preflight, alongside the OpenCode V2 read-only SQLite reader and the
`wasix-isolate` 0.1.10 versioned durable metadata file. This helper is
structural: it does not install a Demand or WASIX dependency, initialize their
stores, or create a Host session. Use it in a trusted `--composition` module:

```js
import { createOpenCodeV2DemandWasixStartupAuthorities } from "@t4lly/opencode-version-adapter"

// `strategy` is the real, already configured Demand persistent Worktree strategy.
// `withExclusiveStartup` and `inspectStoppedHost` MUST be implemented by the
// trusted local launcher; a stub / always-stopped check is unsafe.
export const startupPreflight = createOpenCodeV2DemandWasixStartupAuthorities({
  database: { databasePath, projectId, sourceDirectory },
  wasixMetadataPath, demand: strategy, strategyId: strategy.id, backendId: "demand",
  withExclusiveStartup, inspectStoppedHost,
})
```

The WASIX metadata path MUST point to the **same** durable store that was
used for all native Worktree adoptions/activations, not a separately generated
snapshot. The Host must be stopped and competing launchers excluded before
reading. Unknown suspension evidence, missing metadata, or uncheckpointed
Worktrees block launch. Explicit bootstrap cannot recover lost metadata.
The startup lock covers launch; the WASIX mutation lock must not deadlock
normal Host writes. This is opt-in: direct OpenCode executable launches can
bypass it, and the Host still needs post-start Session admission reconciliation.


### Serializing cooperating OpenCode launches (opt-in, OVA 0.4.9)

The preflight launcher can hold a SQLite OS-backed `BEGIN IMMEDIATE` lock
across **inspection, Demand restore, Host launch and the full child lifetime**.
Create its dedicated local-disk sidecar database explicitly **once**:

```powershell
node .\bin\opencode-startup-lock.mjs init 'D:\State\opencode-startup-gate.db'
node .\bin\opencode-preflight.mjs --composition 'D:\State\preflight.mjs' --mode strict --lock-db 'D:\State\opencode-startup-gate.db' -- 'D:\Tools\opencode.exe'
```

The directory must already exist and be protected from untrusted edits. The
path must be absolute and canonical. Initializing an existing file is refused;
startup will not create or repair a missing or invalid gate. The wrapper still
invokes the composition's `withExclusiveStartup` inside the SQLite gate, so
existing stronger guards remain in force. **All** cooperating OpenCode
launchers must use **one identical sidecar path**. Competing launchers fail
immediately, and an OS-killed owner releases its lock. Use a local filesystem;
network filesystems are not supported by this guarantee.

`--lock-db` does **not** prove that an independently launched Host/Desktop
process is stopped, nor prevent such a process from bypassing the gate.
`inspectStoppedHost` must still prove that separately. This does not alter
OpenCode's auto-resume behavior. It also does not transfer Demand's live Writer
leases from the preflight process into the child Host: the production
composition must supply a verified Writer-lifetime and Host admission design
before enabling real Worktree Sessions. The example above demonstrates the
lock-enabled CLI interface, not a complete production composition.

The SQLite API is optional on Node versions without `node:sqlite`; ordinary
OVA imports remain usable. Running `--lock-db` or initializing the gate on
an unsupported Node version fails closed.
