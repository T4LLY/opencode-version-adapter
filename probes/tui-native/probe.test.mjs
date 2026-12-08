import assert from "node:assert/strict";
import { test } from "node:test";
import { setupProbe } from "./tui.js";
import { setupServer } from "./server.js";
import { describeFailure } from "./evidence.js";
import { definition } from "./rpc.js";

function fixture(registration = "app") {
  const evidence = [], calls = [];
  const location = { directory: process.cwd() };
  let layer, slot, disposed = 0, selection = "beta";
  const context = {
    app: { version: "fixture" }, options: { registration }, location,
    keymap: { layer(factory) { layer = factory(); } },
    ui: { slot(claim) { slot = claim; return () => { disposed++; }; }, dialog: { async select() { return selection; } }, toast: { show() {} } },
    client: { rpc(contract) { assert.equal(contract, definition); return { async read(input, options) { calls.push([input, options]); return { ...input, generation: "test-generation", directory: location.directory }; } }; } },
  };
  const cleanup = setupProbe(context, (event, fields) => evidence.push({ event, ...fields }));
  return { context, evidence, calls, cleanup, mount: () => slot.render(), run: (value) => layer.commands[0].run(value), get layer() { return layer; }, get disposed() { return disposed; }, setSelection(value) { selection = value; } };
}

test("app registration, direct and selected values, explicit location and cleanup", async () => {
  const f = fixture();
  assert.equal(f.layer, undefined);
  f.mount();
  assert.equal(f.layer.commands[0].slash.arguments, true);
  await f.run("alpha"); await f.run();
  assert.deepEqual(f.calls.map(([input]) => input.value), ["alpha", "beta"]);
  assert.deepEqual(f.calls[0][1].location, f.context.location);
  assert.ok(f.calls[0][1].signal instanceof AbortSignal);
  assert.equal(f.evidence.filter(e => e.event === "rpc-pass").length, 2);
  f.cleanup(); f.cleanup(); await f.run("alpha");
  assert.equal(f.disposed, 1); assert.equal(f.calls.length, 2);
});

test("setup registration, cancellation and unsupported input never invoke RPC", async () => {
  const f = fixture("setup");
  f.setSelection(undefined); await f.run(); await f.run("wrong");
  assert.equal(f.calls.length, 0);
  assert.ok(f.evidence.some(e => e.event === "cancel"));
  assert.ok(f.evidence.some(e => e.event === "failure" && e.stage === "input"));
  f.cleanup();
});

test("wrong server location is not accepted", async () => {
  const f = fixture("setup");
  f.context.client.rpc = () => ({ read: async () => ({ value: "alpha", generation: "test", directory: "wrong" }) });
  await f.run("alpha");
  assert.ok(f.evidence.some(e => e.event === "failure" && e.stage === "rpc-response"));
  assert.ok(!f.evidence.some(e => e.event === "rpc-pass"));
  f.cleanup();
});

test("provider-scope failure is recorded without silently trying another registration path", () => {
  const f = fixture();
  f.context.keymap.layer = () => { throw new Error("Keymap.Provider is missing"); };
  f.mount();
  assert.ok(f.evidence.some(e => e.event === "failure" && e.stage === "layer" && e.providerMissing));
  f.cleanup();
});

test("native server returns generation and disposes registration", async () => {
  let handler, disposed = 0;
  const evidence = [];
  const cleanup = await setupServer({ location: { directory: process.cwd() }, rpc: { async register(contract, handlers) { assert.equal(contract, definition); handler = handlers.read; return { async dispose() { disposed++; } }; } } }, (event, fields) => evidence.push({ event, ...fields }));
  const pending = handler({ value: "alpha" });
  assert.ok(pending instanceof Promise, "native RPC handlers must return a Promise");
  const first = await pending;
  assert.equal(first.value, "alpha"); assert.equal(first.directory, process.cwd());
  const second = handler({ value: "beta" });
  assert.ok(second instanceof Promise);
  assert.equal((await second).generation, first.generation);
  await cleanup(); assert.equal(disposed, 1);
  assert.deepEqual(evidence.map(e => e.event), ["server-setup", "server-registered", "server-read", "server-return", "server-read", "server-return", "server-cleanup"]);
});


test("structured RPC failures retain system type but not arbitrary message or data", async () => {
  const f = fixture("setup");
  f.context.client.rpc = () => ({ read: async () => { throw { type: "rpc.unavailable", message: "private path", data: "secret" }; } });
  await f.run("alpha");
  assert.deepEqual(f.evidence.find(e => e.event === "failure"), { event: "failure", stage: "rpc", error: "unknown", rpcType: "rpc.unavailable" });
  assert.deepEqual(describeFailure({ error: { type: "rpc.invalid_input" }, status: 400 }), { error: "unknown", rpcType: "rpc.invalid_input", httpStatus: 400 });
  f.cleanup();
});

test("server registration failure is observable and still rejects setup", async () => {
  const evidence = [];
  const failure = { type: "rpc.internal" };
  await assert.rejects(setupServer({ location: { directory: process.cwd() }, rpc: { async register() { throw failure; } } }, (event, fields) => evidence.push({ event, ...fields })), error => error === failure);
  assert.equal(evidence[1].stage, "register");
  assert.equal(evidence[1].rpcType, "rpc.internal");
});
