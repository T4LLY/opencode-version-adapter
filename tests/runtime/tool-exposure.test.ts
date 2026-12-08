import assert from "node:assert/strict";
import { CAPABILITIES, createOpenCodeServerPlugin, type CustomToolDefinition, type CustomToolRegistration } from "../../src/index.js";
import type { V2ToolEditor, V2ToolInfo } from "../../src/adapters/v2/capabilities/custom-tool-registration.js";
import type { V1ToolRegistration } from "../../src/adapters/v1/capabilities/custom-tool-registration.js";

async function main(): Promise<void> {
  let executions = 0;
  const definition: CustomToolDefinition = {
    description: "test tool", strictArguments: true,
    args: { value: { type: "string", minLength: 1 } },
    execute(args) { executions++; return String(args.value); },
  };
  const namespace = { name: "test", description: "Test operations" };
  const plugin = createOpenCodeServerPlugin({
    id: "exposure-test", requiredCapabilities: [CAPABILITIES.customToolRegistration],
    createBindings({ options }) {
      const code = (options as { codemode?: boolean } | undefined)?.codemode === true;
      const registration: CustomToolRegistration = code ? { get: definition } : { resource: definition };
      return {
        customToolExposure: code ? { codemode: true, namespace } : { codemode: false },
        customToolRegistration: registration,
      };
    },
  });
  function host(codemode: boolean) {
    const tools: V2ToolInfo[] = [];
    const namespaces: unknown[] = [];
    let disposed = 0;
    return { tools, namespaces, get disposed() { return disposed; }, context: {
      options: { codemode }, tool: { transform(callback: (editor: V2ToolEditor) => void) {
        callback({ add(tool) { tools.push(tool); }, namespace(value) { namespaces.push(value); } });
        return { dispose() { disposed++; } };
      } },
    } };
  }
  const direct = host(false);
  const code = host(true);
  const directCleanup = await plugin.setup(direct.context);
  const codeCleanup = await plugin.setup(code.context);
  assert.deepEqual(direct.tools.map(t => [t.name, t.options]), [["resource", { codemode: false }]]);
  assert.deepEqual(direct.namespaces, []);
  assert.deepEqual(code.tools.map(t => [t.name, t.options]), [["get", { namespace: "test", codemode: true }]]);
  assert.deepEqual(code.namespaces, [namespace]);
  const context = { sessionID: "s", messageID: "m", agent: "a", id: "c" };
  for (const tool of [direct.tools[0]!, code.tools[0]!]) {
    assert.equal(tool.input.safeParse({ value: "ok", extra: true }).success, false);
    await assert.rejects(tool.execute({ value: "ok", extra: true }, context));
    await assert.rejects(tool.execute({ value: "" }, context));
    assert.deepEqual(await tool.execute({ value: "ok" }, context), { content: "ok" });
  }
  assert.equal(executions, 2);
  await directCleanup?.();
  assert.equal(direct.disposed, 1);
  assert.equal(code.disposed, 0);
  await codeCleanup?.();
  assert.equal(code.disposed, 1);

  const v1 = await plugin.server({}, { codemode: false }) as { tool: V1ToolRegistration; dispose(): Promise<void> };
  assert.deepEqual(Object.keys(v1.tool), ["resource"]);
  const v1Context = { ...context, directory: "/", worktree: "/", abort: new AbortController().signal,
    metadata() {}, async ask() {} };
  await assert.rejects(v1.tool.resource!.execute({ value: "ok", extra: true }, v1Context));
  assert.equal(executions, 2);
  assert.equal(await v1.tool.resource!.execute({ value: "ok" }, v1Context), "ok");
  await v1.dispose();
  await assert.rejects(plugin.server({}, { codemode: true }), /V1.*Code Mode/);

  const conflict = createOpenCodeServerPlugin({
    id: "exposure-conflict", requiredCapabilities: [CAPABILITIES.customToolRegistration],
    v2ToolNamespace: namespace,
    bindings: { customToolExposure: { codemode: false }, customToolRegistration: { resource: definition } },
  });
  const rejected = host(false);
  await assert.rejects(Promise.resolve().then(() => conflict.setup(rejected.context)), /either legacy/);
  assert.deepEqual(rejected.tools, []);

  const missingNamespace = { options: { codemode: true }, tool: { transform(callback: (editor: V2ToolEditor) => void) {
    callback({ add() { assert.fail("must reject before adding tools"); } }); return { dispose() {} };
  } } };
  await assert.rejects(Promise.resolve().then(() => plugin.setup(missingNamespace)));
}

void main();
