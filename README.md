# opencode-version-adapter

Personal compatibility package for integrating multiple OpenCode generations behind a stable adapter boundary.

This package is primarily maintained for personal use.

It currently focuses on normalizing selected OpenCode v1 and v2 behaviors so consumers do not need to depend directly on generation-specific APIs. Version 0.4.3 forwards a v2 Promise Tool host cancellation signal when supplied (present in the v2.0.12 bridge), while retaining signal-free v2.0.3 behavior. Version 0.4.2 additionally normalizes confirmed Session-not-found errors in v1/v2 Session inspection. Version 0.4.1 corrects capability support metadata so OpenCode v1 root Session creation fails closed as specified, while retaining the OpenCode v2 migration boundary introduced in 0.4.0 for location-based root Session creation, Session location inspection, and consumer-owned Worktree strategy registration.

**This project is not built by the OpenCode team and is not affiliated with OpenCode.**

## Install

npm install @t4lly/opencode-version-adapter

## Usage

Import the stable contract from the package root. `createOpenCodeServerPlugin` creates one server module shape for the supported OpenCode v1/v2 loader baselines without consumer-side version branching.

See [`docs/usage.md`](docs/usage.md) for integration guidelines and recommended usage patterns.

Since 0.5.7, consumers may opt into the original OpenCode context with
`nativeContext: true` in the server factory and supply their own official V1/V2
SDK types. Existing capability users do not need to change. Prefer the native
path for generation-specific features that cannot be represented without loss
by the shared contract.

Registered V2 tools can request permission through the existing normalized
`requestPermission` channel when the Host supplies plugin-level
`permission.assert`. The adapter captures that API at setup and sends the
actual executing Session and agent identity, mapping `permission/patterns/always`
to `action/resources/save`. Native assertion failures propagate unchanged;
consumers remain responsible for distinguishing denials from operational errors.
An absent channel remains absent, and a malformed supplied API fails setup.
Existing policy may allow an assertion without a prompt: this bridge does not
guarantee a fresh one-shot user interaction. The mapping is verified against
OpenCode 2.1.4; older V2 hosts without this API retain fail-closed behavior.

For applications that support more than one harness, see [`docs/harnesses.md`](docs/harnesses.md).

## Offline Host readers

`createOpenCodeV2OfflineReaders()` reads a **stopped** OpenCode V2 Host's own
database read-only and normalizes it across V2 releases: the saved Worktree
inventory and whether root Sessions would auto-resume. Unknown schemas are
reported as unknown or fail with `OfflineHostInspectionError`, never as empty.
The readers make no admission decision. Startup admission, launch gates and
Host lifetime belong to the consumer (for Demand: `demand-runtime/opencode`).
See [`docs/usage.md`](docs/usage.md#opencode-v2-offline-sqlite-evidence).

## Scope

This package is not intended to define a general cross-harness API.

Applications that support multiple harnesses should wrap it behind a higher-level harness abstraction such as `OpenCodeHarness`.

## License

MIT
