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

## Startup preflight

An opt-in `opencode-preflight` wrapper and `runStartupPreflight()` API support
external, fail-closed restoration before OpenCode V2 Host startup.
OpenCode V2 now has a read-only SQLite reader for saved Worktrees and globally
suspended Sessions. A composition helper now connects the real Demand `strategy.prepare()`,
read-only OpenCode V2 SQLite evidence, and the WASIX v1 durable metadata file.
The stopped-process proof and Demand Writer lifetime remain caller-owned.
An opt-in SQLite startup gate now serializes cooperating launchers across
processes (`opencode-startup-lock init` / `opencode-preflight --lock-db`);
unknown schemas still block startup. See
[`docs/usage.md`](docs/usage.md#external-startup-restore-preflight-opt-in).

## Scope

This package is not intended to define a general cross-harness API.

Applications that support multiple harnesses should wrap it behind a higher-level harness abstraction such as `OpenCodeHarness`.

## License

MIT

**Detached Host Writer limitation (0.4.10):** `opencode-preflight` launches an
external child process; Demand Writer leases restored in the parent process are
not inherited by the child. The CLI now refuses external launch whenever
`prepare()` returns any restored persistent Worktree, even if all inventories
agree. `restore-only` remains a diagnostic operation, **not** a handoff or
persistent Host admission. Embedding the Host and Demand lifecycle into one
trusted process or supplying a separately verified Writer handoff is required
before a nonempty persistent Worktree inventory can be launched safely.
