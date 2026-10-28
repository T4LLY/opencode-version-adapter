# Testing

The repository is an npm package and compiles to Node ESM in `dist/`.

## Install development dependencies

npm install

## Type-check

npm run check

## Contract and adapter tests

npm test

The test script compiles the TypeScript sources and script-style tests to `.tmp-test/`, then executes every compiled `*.test.js` file sequentially.

## Build the npm package

npm run build

The build emits JavaScript, declarations, declaration maps, and source maps under `dist/`.

## Real loader smoke

Build first so the smoke test exercises the same compiled package entrypoint that npm consumers import. With the pinned `opencode` v1 and `opencode2` v2 binaries available on PATH, run:

npm run build
node tests/runtime/real-loader-smoke.mjs

## V1 loader trigger

The V1 real-loader smoke uses `opencode session list --format json` from an
isolated workspace to bootstrap the V1 project and observe its `server` hook.
The previous `opencode models` trigger also requested a provider/model catalog,
which can stall for unrelated network or provider initialization. This change
does not bypass the real plugin loader or weaken the required `server` marker.

## Phase 2 V2 custom-tool schema probe

`node tests/runtime/real-loader-smoke.mjs` now also registers a real V2 custom
Tool through OVA, reads the host Tool catalog with `ctx.tool.list()` when
available or a read-only `ctx.tool.transform()` / `editor.list()` inspection on
V2.0.3, checks Standard Schema V1 validation for scalar bounds and optionality,
invokes its registered callback, and confirms cleanup removes it. It does not
require a model account. The inspection transform is disposed after each read.

The default is V2.0.3 (`opencode2`) plus V1.18.30 (`opencode`). For a newer
V2 build, supply its exact version and command as arguments, for example:

```powershell
node tests/runtime/real-loader-smoke.mjs 2.1.4 opencode2
```

The third argument selects the **exact expected V1 version** while preserving
V1.18.30 as the default. For example, if `opencode --version` reports `1.19.3`
and `opencode2 --version` reports `2.0.3`, run:

```powershell
node tests/runtime/real-loader-smoke.mjs 2.0.3 opencode2 1.19.3
```

This checks the installed V1.19.3 loader surface; it does **not** substitute
for the pinned V1.18.30 regression or establish full compatibility for V1.19.3.
The version check remains strict: mismatches still fail before the smoke test.

Do not report an untested version as compatible.

**Limit:** Catalog inspection and schema validation do not trigger
`Tool.snapshot()` and therefore do not prove the host's Standard Schema to
model-visible JSON Schema materialization. The latter must still be observed
with an actual V2 Session model request before the Phase 2 runtime-mapping
change can be justified (or the task can be closed as fully compatible).
The smoke test fails rather than reporting success when registration or
validation does not work; it does not silently change the schema format.

## OpenSpec validation

openspec validate initialize-opencode-version-adapter --type change --strict

## Runner caveat

Do not use `bun test` as the suite command. These tests are executable scripts rather than `bun:test` registrations.

## Phase 3 scalar and Session regression coverage

`npm test` checks the V1 and V2 mappings with the same scalar argument
constraints: required command, optional count/quiet, string length, integer
range, descriptions and no implicit type coercion. The V2 unit test also
checks Zod's **local** JSON Schema materialization. Session regression tests
keep `location.directory` distinct from `location.workspaceID`, and reject
missing or mismatched host data without inventing a Worktree identity.

The real-loader smoke checks registration, Standard Schema validation, direct
callback invocation and disposal on an actual V2 host. It does **not** prove
model-visible `Tool.snapshot()` materialization or host-dispatched invalid tool
calls. Those require a separate model-backed Session test and must not be
reported as passing from these tests alone.


Startup authorities: `node --test .tmp-test/tests/startup/real-authorities.test.js`
(after `npm run test:compile`). Confirms stopped-Host OpenCode SQLite evidence,
WASIX file validity and Demand `prepare()` ordering; this test does not start
the real OpenCode host or substitute for Windows/Linux restart E2E.

Startup gate: `npm run test:startup-lock` covers real inter-process
SQLite exclusion, explicit initialization, crash release and CLI admission.
Linux coverage does not establish Windows/ProjFS Host startup behavior.

Startup CLI additionally rejects a populated Demand restored inventory before
spawning an external OpenCode Host. A test with an empty inventory verifies
that the existing launch lock and stopped-Host checks still work.
