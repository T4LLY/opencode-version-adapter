import assert from "node:assert/strict";
import { test } from "node:test";
import { CAPABILITIES, createOpenCodeServerPlugin } from "../../src/index.js";

const definition = { id: "test", methods: { read: { input: {}, output: {} } }, events: { changed: { schema: {} } } };
function host() {
  const calls: string[] = [];
  const rpc = Object.assign(() => {}, { async register(_definition: unknown, handlers: Record<string, (input: unknown) => unknown>) {
    assert.equal(await handlers.read(null), "snapshot");
    calls.push("register");
    return { events: { async emit(name: string) { calls.push(name); } }, async dispose() { calls.push("dispose"); } };
  } });
  return { rpc, calls };
}

test("optional V2 RPC forwards and disposes once, V1 and missing RPC omit it", async () => {
  const native = host();
  let unsupported = 0;
  const plugin = createOpenCodeServerPlugin({ id: "test", requiredCapabilities: [CAPABILITIES.serverLifecycle], optionalPluginRpc: true,
    async createBindings({ pluginRpc }) {
      if (!pluginRpc) unsupported++;
      else { const publisher = await pluginRpc.register(definition, { read: () => "snapshot" }); await publisher.emit("changed", {}); }
      return {};
    },
  });
  const cleanup = await plugin.setup(native);
  await cleanup?.(); await cleanup?.();
  await plugin.setup({}); await plugin.server({});
  assert.equal(unsupported, 2);
  assert.deepEqual(native.calls, ["register", "changed", "dispose"]);
});

test("RPC rolls back if binding setup fails", async () => {
  const native = host();
  const plugin = createOpenCodeServerPlugin({ id: "test", requiredCapabilities: [], optionalPluginRpc: true,
    async createBindings({ pluginRpc }) {
      await pluginRpc!.register(definition, { read: () => "snapshot" });
      throw new Error("failure");
    },
  });
  await assert.rejects(async () => plugin.setup(native), /failure/);
  assert.deepEqual(native.calls, ["register", "dispose"]);
});
