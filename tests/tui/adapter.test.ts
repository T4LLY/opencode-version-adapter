import assert from "node:assert/strict";
import { test } from "node:test";
import { createOpenCodeTuiPlugin, type TuiAdapter, type TuiCommand, type TuiSelection } from "../../src/tui/index.js";

const definition = { id: "fixture", methods: { read: { input: {}, output: {} } }, events: {} };
const command = (run: TuiCommand["run"]): TuiCommand => ({ id: "fixture.read", title: "Read", slash: { name: "fixture", arguments: true }, run });
function fixture() {
  type Layer = () => { mode: "global"; commands: readonly TuiCommand[] };
  type Slot = { append: "app"; render(): null };
  const layers: Layer[] = [], slots: Slot[] = [], calls: unknown[][] = [];
  let mounted = false, removed = 0;
  const host = {
    app: { version: "2.4.4" }, options: { fixture: true }, location: { directory: "/fixture" } as { directory: string; workspaceID?: string } | undefined,
    data: { location: { default: () => ({ directory: "/default" }) } },
    keymap: { layer: (factory: Layer) => { assert.ok(mounted, "requires app provider"); layers.push(factory); } },
    ui: {
      slot: (claim: Slot) => { slots.push(claim); return () => { removed++; }; },
      dialog: { select: async (_: TuiSelection): Promise<string | undefined> => "b" },
      toast: { show: (input: unknown) => { calls.push(["toast", input]); } },
    },
    client: { rpc: (contract: unknown) => ({ read: async (input: unknown, options: unknown) => { calls.push(["rpc", contract, input, options]); return { ok: true }; } }) },
  };
  return { host, layers, slots, calls, get removed() { return removed; }, mount(i = 0) { mounted = true; try { return slots[i].render(); } finally { mounted = false; } } };
}

test("independent TUI capability detection fails closed before consumer setup", async () => {
  let called = false;
  const plugin = createOpenCodeTuiPlugin({ id: "fixture", requiredCapabilities: ["commands"], setup() { called = true; } });
  const { host } = fixture();
  await assert.rejects(plugin.setup({ ...host, app: { version: "1.18.30" } }), /V2 TUI context/);
  await assert.rejects(plugin.setup({ ...host, ui: {} }), /commands/);
  assert.equal(called, false);
});

test("commands register only in app scope, preserve raw input, and fence unload", async () => {
  const f = fixture();
  const received: unknown[] = [];
  let adapter!: TuiAdapter;
  let cleaned = 0;
  const plugin = createOpenCodeTuiPlugin({ id: "fixture", requiredCapabilities: ["commands"], setup(api) {
    adapter = api;
    api.registerCommands([command((input) => { received.push(input); })]);
    assert.throws(() => api.registerCommands([command(() => {})]), /duplicate/);
    api.registerCommands([{ ...command(() => {}), id: "fixture.other", slash: { name: "other" } }]);
    return () => { cleaned++; };
  } });
  const dispose = await plugin.setup(f.host);
  assert.equal(f.layers.length, 0);
  assert.equal(f.slots.length, 1);
  assert.equal(f.slots[0].append, "app");
  f.mount();
  assert.equal(f.layers[0]().mode, "global");
  assert.equal(f.layers[0]().commands.length, 2);
  const native = f.layers[0]().commands[0];
  assert.equal(native.slash.arguments, true);
  await native.run("  raw input ");
  assert.deepEqual(received, ["  raw input "]);
  assert.throws(() => adapter.registerCommands([]), /setup/);
  await Promise.all([dispose(), dispose()]);
  await native.run("stale");
  f.mount();
  assert.equal(f.layers.length, 1);
  assert.equal(f.layers[0]().commands.length, 0);
  assert.equal(f.removed, 1);
  assert.equal(cleaned, 1);
  const disposeNew = await plugin.setup(f.host);
  f.mount(1);
  await f.layers[1]().commands[0].run("new");
  assert.deepEqual(received, ["  raw input ", "new"]);
  await disposeNew();
});

test("failed consumer setup never publishes a slot", async () => {
  const f = fixture();
  const plugin = createOpenCodeTuiPlugin({ id: "fixture", requiredCapabilities: ["commands"], setup(api) {
    api.registerCommands([command(() => {})]);
    throw new Error("setup failed");
  } });
  await assert.rejects(plugin.setup(f.host), /setup failed/);
  assert.equal(f.slots.length, 0);
});

test("slot registration failure cleans up consumer once", async () => {
  const f = fixture();
  let cleaned = 0;
  f.host.ui.slot = () => { throw new Error("slot failed"); };
  const plugin = createOpenCodeTuiPlugin({ id: "fixture", requiredCapabilities: ["commands"], setup(api) {
    api.registerCommands([command(() => {})]);
    return () => { cleaned++; };
  } });
  await assert.rejects(plugin.setup(f.host), /slot failed/);
  assert.equal(cleaned, 1);
});

test("selection, current client/location RPC, expected location guard and rejection", async () => {
  const { host, calls } = fixture();
  let api!: TuiAdapter;
  const dispose = await createOpenCodeTuiPlugin({ id: "fixture", requiredCapabilities: ["selection", "toast", "rpc"], setup(adapter) { api = adapter; } }).setup(host);
  const input = { title: "Select", current: "a", options: [{ title: "B", value: "b" }] };
  assert.equal(await api.select(input), "b");
  host.ui.dialog.select = async () => undefined;
  assert.equal(await api.select(input), undefined);
  api.toast({ message: "ok" });
  const original = api.getLocation();
  assert.deepEqual(await api.callRpc(definition, "read", { x: 1 }, original), { ok: true });
  const rpcCall = calls[1];
  assert.deepEqual(rpcCall.slice(0, 3), ["rpc", definition, { x: 1 }]);
  assert.deepEqual((rpcCall[3] as { location: unknown }).location, { directory: "/fixture" });
  host.location!.workspaceID = "changed";
  await assert.rejects(api.callRpc(definition, "read", {}, original), /location changed/);
  assert.equal(calls.length, 2);
  host.location = undefined;
  host.client = { rpc: () => ({ read: async (_: unknown, options: unknown) => { calls.push(["replacement", options]); return { ok: false }; } }) };
  assert.deepEqual(await api.callRpc(definition, "read", {}), { ok: false });
  assert.deepEqual((calls[2][1] as { location: unknown }).location, { directory: "/default" });
  host.location = { directory: "" };
  await assert.rejects(api.callRpc(definition, "read", {}), /Invalid TUI RPC location/);
  host.location = undefined;
  await assert.rejects(api.callRpc(definition, "toString", {}), /Undeclared/);
  const failure = { type: "rpc.internal" };
  host.client.rpc = () => ({ read: async () => { throw failure; } });
  await assert.rejects(api.callRpc(definition, "read", {}), (error) => error === failure);
  await dispose();
  assert.equal(api.supports("rpc"), false);
  await assert.rejects(api.callRpc(definition, "read", {}), /disposed/);
});

test("teardown aborts owned RPC requests and discards late selection", async () => {
  const { host } = fixture();
  let api!: TuiAdapter;
  let signal!: AbortSignal;
  let finish!: (value: { ok: boolean }) => void;
  let select!: (value: string) => void;
  host.client.rpc = () => ({ read: async (_: unknown, options: unknown) => {
    signal = (options as { signal: AbortSignal }).signal;
    return new Promise<{ ok: boolean }>((resolve) => { finish = resolve; });
  } });
  host.ui.dialog.select = () => new Promise<string>((resolve) => { select = resolve; });
  const dispose = await createOpenCodeTuiPlugin({ id: "fixture", requiredCapabilities: ["rpc", "selection"], setup(adapter) { api = adapter; } }).setup(host);
  const rpc = api.callRpc(definition, "read", {});
  const selection = api.select({ title: "Select", options: [] });
  await dispose();
  assert.equal(signal.aborted, true);
  finish({ ok: true });
  select("late");
  await assert.rejects(rpc, /disposed/);
  assert.equal(await selection, undefined);
});
