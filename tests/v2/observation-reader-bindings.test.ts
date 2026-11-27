import assert from "node:assert/strict";
import { test } from "node:test";
import { CAPABILITIES, createOpenCodeServerPlugin, type OpenCodeServerBindingsContext } from "../../src/index.js";

test("reader controllers are opt-in, lazy, and unavailable in V1", async () => {
  let context: OpenCodeServerBindingsContext | undefined;
  let reads = 0;
  const host = { tool:{list:()=>{reads++; return [];}}, mcp:{list:()=>{reads++; return [];}}, vcs:{diff:()=>{reads++; return [];} } };
  const plugin = createOpenCodeServerPlugin({id:"readers-test",requiredCapabilities:[CAPABILITIES.toolCatalog,CAPABILITIES.vcsDiff],createBindings(value){context=value; return {};}});
  const cleanup = await plugin.setup(host);
  assert.equal(reads,0);
  assert.ok(context?.toolCatalog); assert.ok(context?.vcsDiff);
  await context.toolCatalog.mcpTools(); await context.vcsDiff.working(); assert.equal(reads,3);
  await cleanup?.();
  await assert.rejects(plugin.server({}));
  const existing = createOpenCodeServerPlugin({id:"no-readers",requiredCapabilities:[],createBindings(value){ assert.equal(value.toolCatalog,undefined); assert.equal(value.vcsDiff,undefined); return {}; }});
  const stop = await existing.setup(host); await stop?.(); assert.equal(reads,3);
});

test("reader controllers coexist with optional RPC registration and cleanup", async () => {
  const calls: string[] = [];
  const host = {
    rpc: { async register() {
      calls.push("rpc-register");
      return { events: { async emit() { calls.push("rpc-emit"); } }, async dispose() { calls.push("rpc-dispose"); } };
    } },
    tool: { list: () => [{ id: "mcp.one", options: { namespace: "server" } }] },
    mcp: { list: () => [{ name: "server" }] },
    vcs: { diff: () => [{ file: "a.txt", patch: "+new\n" }] },
  };
  const plugin = createOpenCodeServerPlugin({
    id: "rpc-readers-test",
    optionalPluginRpc: true,
    requiredCapabilities: [CAPABILITIES.toolCatalog, CAPABILITIES.vcsDiff],
    async createBindings({ pluginRpc, toolCatalog, vcsDiff }) {
      assert.ok(pluginRpc); assert.ok(toolCatalog); assert.ok(vcsDiff);
      assert.deepEqual(await toolCatalog.mcpTools(), [{ id: "mcp.one", namespace: "server" }]);
      assert.deepEqual(await vcsDiff.working(), [{ file: "a.txt", patch: "+new\n" }]);
      const publisher = await pluginRpc.register({ id: "test", methods: {}, events: { changed: { schema: {} } } }, {});
      await publisher.emit("changed", {});
      return {};
    },
  });
  const cleanup = await plugin.setup(host);
  await cleanup?.(); await cleanup?.();
  assert.deepEqual(calls, ["rpc-register", "rpc-emit", "rpc-dispose"]);
});
