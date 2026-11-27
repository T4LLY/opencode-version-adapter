# Live event observation probe (OpenCode 2.4.2 / OVA 0.5.2)

Development-only comparison of the public native Promise API and the public OVA contract. Nothing under this directory is included in the published adapter, and no production capability or version changes. The two plugins do not register tools, alter prompts, invoke models, modify permissions or change hook values. Session inspection performs read-only lookups. Use a disposable project and synthetic content; do not enable these plugins for normal work. Capture overhead and incomplete events are possible.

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
- `registration`, `diagnostic`, `lifecycle`: verify attachment and teardown; `queue-overflow` or nonzero final `dropped` indicates incomplete data. Unknown event types are represented by a stable per-process alias rather than an arbitrary raw string.

Example PowerShell (using the same temporary directory as the server; adjust the path if the server runs under a different account or environment):

```powershell
$probeLogs = Join-Path (node -p 'require("node:os").tmpdir()') 'opencode-version-adapter/event-observation'
Get-ChildItem (Join-Path $probeLogs '*.jsonl') | Sort-Object LastWriteTime -Descending
Get-Content (Join-Path $probeLogs '*.jsonl') | jq -c 'select(.channel == "diagnostic" or .channel == "registration" or .channel == "lifecycle")'
Get-Content (Join-Path $probeLogs '*.jsonl') | jq -c 'select(.channel == "event") | {source,event,eventID,ids,durable}'
Get-Content (Join-Path $probeLogs '*.jsonl') | jq -c 'select(.channel == "execution" or .channel == "tool.execute.after") | {source,channel,ids,values,names}'
```

Each row has a per-file sequence, PID, wall time and monotonic receive time. Correlation aliases use HMAC with an ephemeral per-process key shared by both probes in the same JS global; aliases cannot be compared across server restarts or isolated JS realms. No raw IDs, free text, paths, commands, tool input/output values, errors, arbitrary object keys, form answers, headers, env or internal reasoning are persisted. Shape is bounded and shows known schema keys, types and sample array structure, with unknown field counts. Only fixed enum values and a small set of structural numbers/booleans are exposed. This is not a general-purpose secret detector. Shape-only capture cannot establish byte-exact output preservation or unknown field names, so any additional observations must be deliberately allowlisted. Real host/Windows tests are pending.

References (fixed 2.4.2 commit): `packages/plugin/src/promise/{plugin,session,tool,event,shell,permission}.ts` and `packages/schema/{src/event.ts,src/session-event.ts,src/form.ts,src/permission.ts}` at `fc31a485317970bcf6be7b431a9830aaef875731`.
