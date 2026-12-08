import assert from "node:assert/strict";
import { test } from "node:test";
import { createV2PluginRpc } from "../../src/adapters/v2/capabilities/plugin-rpc.js";

const definition = { id: "fixture", methods: { sync: { input: {}, output: {} }, async: { input: {}, output: {} }, fail: { input: {}, output: {} } }, events: {} };
test("server RPC bridge always returns a Promise without changing consumer semantics", async () => {
  const cause = new Error("failure");
  let disposeCount = 0;
  const bridge = createV2PluginRpc({ rpc: {
    async register(contract: unknown, handlers: Record<string, (input: unknown) => unknown>) {
      assert.equal(contract, definition);
      const sync = handlers.sync("input");
      const asynchronous = handlers.async("input");
      assert.ok(sync instanceof Promise);
      assert.ok(asynchronous instanceof Promise);
      assert.equal(await sync, "input");
      assert.equal(await asynchronous, "input");
      const failed = handlers.fail(null);
      assert.ok(failed instanceof Promise);
      await assert.rejects(failed, (error) => error === cause);
      return { events: { async emit() {} }, async dispose() { disposeCount++; } };
    },
  } })!;
  await bridge.controller.register(definition, { sync: (input) => input, async: async (input) => input, fail: () => { throw cause; } });
  bridge.seal();
  await bridge.dispose();
  await bridge.dispose();
  assert.equal(disposeCount, 1);
});
