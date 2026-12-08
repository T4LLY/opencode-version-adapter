# Native V2 TUI feasibility probe

Development-only fixture for OVA 0.5.4. No imports from OVA, no published exports, no version change, no FOA code, no configuration writes by the plugin, and no service restart or dynamic Agent modification. The baseline OpenSpec requires independent runtime evidence before implementing a TUI adapter (`initialize-opencode-version-adapter`, TUI adaptation requirement).

The public native API is exercised directly. The fixture tests both `setup` and an `app` slot render independently because some older V2 hosts required the latter to access the keymap provider. The native RPC definition uses portable JSON Schema; the read-only RPC echoes a fixed synthetic value and reports the server generation and location directory. The handler is asynchronous, as required by the [V2.4.4 Promise RPC contract](https://github.com/anomalyco/opencode/blob/v2.4.4/packages/plugin/src/promise/rpc.ts#L10-L15). The client explicitly supplies its current location and checks the result. There is no model call in the plugin.

References: [V2.0.3 TUI context](https://github.com/anomalyco/opencode/blob/v2.0.3/packages/plugin/src/tui/context.ts), [current TUI API](https://opencode.ai/docs/build/plugins/cli/), [RPC](https://opencode.ai/docs/build/plugins/rpc/), [client location options](https://opencode.ai/docs/build/client), [plugin loading](https://opencode.ai/docs/build/plugins/), [standalone CLI](https://opencode.ai/docs/cli/), [OMO Slim provider-scoped registration](https://github.com/alvinunreal/oh-my-opencode-slim/blob/master/src/v2/codemap.md). These are source references, not runtime certification of the installed version.

## Offline verification

```powershell
node --test probes/tui-native/probe.test.mjs
npm run ci
```

The fixture tests exercise simulated hosts; they do not verify the real loader, provider scope, TUI dispatch, server RPC validation or host cleanup.

## Windows real-runtime exercise

Run in a fresh PowerShell process from the OVA checkout. The launcher creates a disposable project and redirects the XDG and OpenCode config paths, then explicitly requests `--standalone`. It does not stop or restart the normal service. Check `opencode --help` if the installed V2 release does not recognize `--standalone`; do not silently fall back to a shared server. The launcher itself and the exact runtime behavior of path isolation require Windows verification. If your usual plugins or sessions appear, exit immediately and report isolation failure. No provider account or model prompt should be needed. Do not use real data.

```powershell
pwsh -NoProfile -File ./probes/tui-native/run.ps1 -Registration app
```

In the disposable TUI, open the command palette and check that exactly one `OVA native TUI probe` is present. Then enter each of these separately using the slash command UI (do not send ordinary prompts):

1. `/ova-tui-probe alpha` — toast `RPC OK: alpha`.
2. `/ova-tui-probe` — choose `beta`; toast `RPC OK: beta`.
3. `/ova-tui-probe` — press Escape; toast `Cancelled; no RPC`.
4. `/ova-tui-probe wrong` — toast `FAIL: input`; no RPC.

Confirm no conversation message was created. If the slash command is missing, do not submit it as a normal prompt. Exit the TUI. Run the second mode separately:

```powershell
pwsh -NoProfile -File ./probes/tui-native/run.ps1 -Registration setup
```

Repeat the same checks. A `failure` row with `stage: layer` and `providerMissing: true` is evidence of a provider-scope limitation, not a successful setup. No automatic fallback is attempted. If the host exposes plugin enable/disable or reload controls within the isolated TUI, optionally disable and re-enable the fixture, then verify that its command disappears and reappears once. Record whether cleanup was observed; do not infer host cleanup from a successful command. Do not use a service-wide reload to exercise this.

## Collect evidence

```powershell
$logs = Join-Path ([System.IO.Path]::GetTempPath()) 'opencode-version-adapter/tui-native'; $latest = Get-ChildItem $logs -Filter 'tui-*.jsonl' | Sort-Object LastWriteTime -Descending | Select-Object -First 1; if ($latest) { $id = $latest.BaseName.Substring(4); foreach ($side in @('tui','server')) { $path = Join-Path $logs "$side-$id.jsonl"; if (Test-Path $path) { Split-Path -Leaf $path; Get-Content $path } else { "MISSING: $side-$id.jsonl" } } }
```

Return the exact OpenCode version, the paired output above after each mode (the launcher prints the run ID), and whether the palette, cancellation, history and optional unload checks behaved correctly. The logs record synthetic input classes, generation UUIDs, version and location-match status, not raw paths, arbitrary arguments or provider credentials. A missing server log means the paired server recorder was not reached or the server did not inherit the run ID; inspect the isolated host logs and other recent server logs, with secrets redacted. A `server-registered` without a matching `server-read` indicates failure before handler execution; a `server-read` without `server-return` indicates that the handler did not reach its return point; a `server-return` without `rpc-pass` indicates failure after the return point (including host Promise bridging, output validation, transport, or client-side verification). `rpc-response` identifies the last of these. Structured RPC system error types and numeric HTTP statuses are logged when available; arbitrary error messages, payloads and stack traces are deliberately excluded. The launcher leaves its disposable files for diagnosis; remove those directories manually after exiting both test instances.

Do not treat passing RPC and selection as proof that the host can safely persist or reload a FOA preset. Actual configuration persistence, restart and Agent consistency are separate FOA requirements. No new TUI capability is claimed until the relevant runtime evidence exists.
