# Live event observation probe (OpenCode 2.4.2 / OVA 0.5.2)

Development-only comparison of the public native Promise API and the public OVA contract. Nothing under this directory is included in the published adapter, and no production capability or version changes. The two plugins do not register tools, alter prompts, invoke models, modify permissions or change hook values. Session inspection performs read-only lookups. The optional targeted measurement mode additionally reads the tool/MCP catalogs and VCS working diff. The separate API projection script accepts only piped read-only responses. Use a disposable project and synthetic content; do not enable these plugins for normal work. Capture overhead and incomplete events are possible.

## Enable on Windows

From the OVA repository, build and run the offline probe tests:

```powershell
npm run build
node --test probes/event-observation/probe.test.mjs
```

The actual-adapter comparison test requires the built `dist/index.js` and its installed dependencies; it is skipped if no build exists. The other tests use fake hosts and do not require OpenCode. A passing test does not prove the real loader works.

Add the two **directories** to the existing OpenCode V2 `plugins` array (do not replace unrelated entries). Example assuming the repository is `E:/Git/opencode-version-adapter`:

```jsonc
{
  "plugins": [
    "E:/Git/opencode-version-adapter/probes/event-observation/native",
    "E:/Git/opencode-version-adapter/probes/event-observation/ova"
  ]
}
```

Restart the OpenCode server, not just the TUI (`opencode service restart` when using the service). Open the disposable project and start a fresh session. The native plugin loads independently even if the adapter fails to load. Both should write a `lifecycle` row with `phase: ready` before the exercise; registration failures and adapter setup failures are explicit. If the logs do not appear, check the OpenCode server log and configuration; absence of files does not prove the events are unavailable.

## Exercise

Use a disposable project containing only synthetic data. Perform these actions as supported by the installed host and agents:

1. Ask a simple question; send another prompt while working, using both steer and queue if available.
2. Read, create, edit, rename and delete a disposable text file; ask the agent to run a successful and a deliberately failing command (e.g. `pwsh -NoProfile -Command 'exit 7'`).
3. Exercise a harmless MCP tool, Code Mode internal calls, a Skill, and a foreground/background Subagent; test a permission prompt and an assistant question (form).
4. Change models, compact, interrupt/resume, and use two sessions concurrently. Allow pending background work to finish. Do not intentionally provoke provider failures or send real secrets.
5. Remove both entries and restart the server, so normal cleanup can flush pending rows. An absent `closed` record indicates an incomplete capture, not absence of events.

Logs are written under `opencode-version-adapter/event-observation/` in the OpenCode server process's OS temporary directory (`node:os.tmpdir()`; normally `%TEMP%` on Windows), one unique `native-*.jsonl` or `ova-*.jsonl` per setup. No new logs are written to the OVA source tree or DevLedger's `.journal`. Restart the server after updating the probe. Once old probe instances have stopped and any needed logs have been collected, the old `probes/event-observation/logs/` directory can be deleted manually; its Git ignore rule remains for safety. Logs are not automatically removed by the probe, but the OS may clean its temporary directory. Use file creation timestamps to identify the relevant run and collect both corresponding files, including diagnostics and lifecycle records. The temporary directory is not an access-control boundary.

## Interpretation

- `event`: same host-event projection on both sides. Match `eventID`, inspect `durable.seq`, session/message IDs and types. Do not compare arrival order across different streams as if globally causal.
- `tool.execute.before`, `tool.execute.after` (native) vs `execution` (OVA): match `ids.sessionID`, `ids.messageID`, `ids.callID`. OVA's tool phase is in `values.kind`; native's terminal state in `values.status`. Model, agent and tool names are aliases.
- `session.prompt`, `session.experimental.model.resolve`, `session.experimental.idle` (native) vs `execution` (OVA): compare session/message aliases and shapes. Native-only `session.retry`, `session.compaction`, `session.fork`, `shell.create.before`, `permission.evaluate` are intentional; inspect whether equivalent information is available as OVA host events before proposing new capabilities.
- `session.get`: read-only lookup for observed session IDs; successful rows include aliased session and parent IDs. Failed lookups may retry on subsequent observations (up to three attempts); missing rows are not proof of no parent. `location` records location structure and aliased project/workspace identity, and aliased paths, not raw paths.
- `registration`, `diagnostic`, `lifecycle`: verify attachment and teardown; `queue-overflow` or nonzero final `dropped` indicates incomplete data. Unknown event types are represented by a stable alias under the current correlation key rather than an arbitrary raw string.

Example PowerShell (using the same temporary directory as the server; adjust the path if the server runs under a different account or environment):

```powershell
$probeLogs = Join-Path (node -p 'require("node:os").tmpdir()') 'opencode-version-adapter/event-observation'
Get-ChildItem (Join-Path $probeLogs '*.jsonl') | Sort-Object LastWriteTime -Descending
Get-Content (Join-Path $probeLogs '*.jsonl') | jq -c 'select(.channel == "diagnostic" or .channel == "registration" or .channel == "lifecycle")'
Get-Content (Join-Path $probeLogs '*.jsonl') | jq -c 'select(.channel == "event") | {source,event,eventID,ids,durable}'
Get-Content (Join-Path $probeLogs '*.jsonl') | jq -c 'select(.channel == "execution" or .channel == "tool.execute.after") | {source,channel,ids,values,names}'
```

Each row has a per-file sequence, PID, wall time and monotonic receive time. Schema 2 uses an HMAC key in the OS temporary log directory (`correlation.key`). The `correlation` row contains its non-secret identifier (`keyID`); compare only logs with the same keyID. Keep the key locally until all measurements are finished. **Upload only the JSONL files, never `correlation.key` or `measurement-target.txt`.** The key permits comparison across independent server processes and restarts, but reduces unlinkability if reused or disclosed. Delete it after stopping both probes when comparison is complete; old schema-1 aliases are not comparable. No raw IDs, free text, paths, commands, tool input/output values, errors, arbitrary object keys, form answers, headers, env or internal reasoning are persisted. Shape is bounded and shows known schema keys, types and sample array structure, with unknown field counts. Only fixed enum values, fixed synthetic marker matches, and structural counts/booleans are exposed. This is not a general-purpose secret detector or an access-control boundary. Shape-only capture cannot establish byte-exact output preservation. Real host/Windows tests are pending.

## Targeted MCP / snapshot / replay measurement (schema 2)

The fixed 2.4.2 source could not be fetched again. Current official [server plugin API](https://opencode.ai/docs/build/plugins/server/) documents `tool.list()`, `mcp.list()` and `vcs.diff({mode:"working",context:3})`; [HTTP API](https://opencode.ai/docs/api) documents `session.diff` and experimental `session.log`. Availability and response schemas in the installed version must be measured, not assumed. `api-surface` rows report candidate method presence in the native context and candidate capability/binding presence in OVA; presence alone does not establish usability. The HTTP route is not an OVA contract. No unverified native replay or snapshot method is called.

### 1. Select the disposable project

Use a dedicated Git project with no real data and no configured content filters. Run the following **from that project**, not the adapter repository. The active read-only measurements are disabled unless the exact location matches the locally configured target. The normal passive event probe still receives global events, so close unrelated sessions while measuring.

```powershell
$probeLogs = Join-Path (node -p 'require("node:os").tmpdir()') 'opencode-version-adapter/event-observation'
New-Item -ItemType Directory -Path $probeLogs -Force | Out-Null
Set-Content -LiteralPath (Join-Path $probeLogs 'measurement-target.txt') -Value (Get-Location).Path -Encoding utf8
Set-Content -LiteralPath 'ova-probe.txt' -Value 'OVA_PROBE_BEFORE' -Encoding utf8
git add -- ova-probe.txt
git -c user.name="OVA Probe" -c user.email="probe@example.invalid" commit -m "Prepare probe fixture"
opencode service restart
```

The project must already be initialized as a Git repository and both original probe entries must be enabled. Use a fresh session and execute these **separate** prompts; do not stage or commit the edits during the measurement:

1. Use one available read-only MCP tool with synthetic input, then report completion. If no MCP is configured, report that instead; do not invent an MCP execution.
2. Read `ova-probe.txt` using the built-in file tool, replace its entire content with `OVA_PROBE_AFTER` and a newline, then report completion. Do not commit it.

The first scoped step/tool event starts a catalog read; a scoped Step with a nonempty file list triggers the VCS working diff read (up to four requests per native plugin instance; one diff in flight at a time). Reads are asynchronous, with a five-second observation deadline; a timed-out underlying host request may continue. `started` without a terminal row indicates incomplete observation. The VCS result is **not** a session snapshot diff. `toolEvidence` includes only fixed candidate origin fields and aliased identifiers from Tool metadata, catalog entries and events. An identifier match does not prove MCP origin without evidence. `snapshotEvidence` includes Step snapshot identifiers, file counts and aliases. `measurement` diff evidence includes patch presence/byte length, line counts, truncation flags where exposed, and presence of the fixed synthetic before/after markers. No actual patch body is logged.

### 2. Read the actual session snapshot diff

Find the synthetic session's raw ID locally using `opencode session list --format json` and enter it in the variable below. Do not share the raw session list. Immediately after prompt 2, before sending another prompt, run the documented GET endpoint (latest user turn). The adapter repository path is the same as in the original configuration; adjust only if yours differs.

```powershell
$sessionId = Read-Host 'Disposable session ID'
$apiProbe = 'E:/Git/opencode-version-adapter/probes/event-observation/api-probe.mjs'
opencode api GET "/api/session/$sessionId/diff" | node $apiProbe diff
```

This reads the session turn diff, not the Git working diff. The projection checks the fixed marker lines and `more` when returned; these are evidence, not a full completeness proof. The command does not save the raw API response. If the installed CLI cannot call the route or its response cannot be parsed, retain the diagnostic JSONL and tell us what failed (without raw contents). See the official [CLI reference](https://opencode.ai/docs/cli/commands).

### 3. Measure restart and missed-event recovery

Keep `correlation.key` throughout. Disable both probe entries, restart the server, and send one synthetic prompt in the same session (e.g. reply only `OVA_PROBE_GAP`). Re-enable both entries, restart the server, and send one further prompt in that same session (e.g. reply only `OVA_PROBE_RESUMED`). Wait for the turn to finish. Then read the experimental durable log with live following disabled:

```powershell
opencode api GET "/api/experimental/session/$sessionId/log?follow=false" | node $apiProbe log
```

Optional: repeat with `&after=<last observed durable sequence>` appended to the URL, replacing the placeholder with the actual number. The projection supports JSON, JSONL and SSE data records and records recognized events and `log.synced` watermarks; unknown schemas are explicitly reported. Input is capped at 16 MiB and log output at 1000 rows. Match API-event and native/OVA event IDs using the same `keyID`. Compare `durable.seq` and watermarks to check whether gap events are recoverable. A sequence gap alone does not prove loss (reasoning events are intentionally excluded, and filtering may also account for gaps). The ordinary event stream is volatile. HTTP recovery does not establish recovery of Hook-only data, nor does it authorize a direct HTTP dependency in DevLedger.

### 4. Collect results

Remove both probe entries and restart to flush. Upload the new `native-*.jsonl`, `ova-*.jsonl` and `api-*.jsonl` files (schema 2) from the two live runs and API measurements. Do not send the temporary key, target file or raw API responses. After collecting, remove `measurement-target.txt` and `correlation.key` when no probe is active; do not delete them between the runs. Report any API/CLI error by status or redacted message. No production code or package version changes are included.


References (fixed 2.4.2 commit): `packages/plugin/src/promise/{plugin,session,tool,event,shell,permission}.ts` and `packages/schema/{src/event.ts,src/session-event.ts,src/form.ts,src/permission.ts}` at `fc31a485317970bcf6be7b431a9830aaef875731`.
