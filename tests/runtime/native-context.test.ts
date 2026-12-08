import assert from "node:assert/strict";
import {
  CAPABILITIES,
  AdapterInitializationError,
  UnsupportedCapabilityError,
  createOpenCodeServerPlugin,
  type OpenCodeServerBindingsContext,
  type OpenCodeServerBindingsFactory,
  type OpenCodeServerPluginOptions,
} from "../../src/index.js";

// Deliberately disjoint fixture types. The consumer supplies its own SDK
// types instead of OVA declaring another copy of either SDK's contract.
interface V1Fixture {
  readonly marker: string;
  read(): string;
}
interface V2Fixture {
  readonly options: unknown;
  readonly tool: { readonly marker: string; read(): string };
}

async function testNativeContext(): Promise<void> {
  const v1Options = { version: 1 };
  const v2Options = { version: 2 };
  const v1: V1Fixture = {
    marker: "v1",
    read() { return this.marker; },
  };
  const v2: V2Fixture = {
    options: v2Options,
    tool: { marker: "v2", read() { return this.marker; } },
  };
  const activations: unknown[] = [];
  let disposed = 0;
  const plugin = createOpenCodeServerPlugin<V1Fixture, V2Fixture>({
    id: "native-context-probe",
    nativeContext: true,
    requiredCapabilities: [CAPABILITIES.serverLifecycle],
    async createBindings({ native, options }) {
      await Promise.resolve();
      activations.push(native.context);
      if (native.generation === "v1") {
        assert.equal(native.context, v1);
        assert.equal(native.context.read(), "v1");
        assert.equal(options, v1Options);
        // @ts-expect-error V2 domain is not a V1 property.
        void native.context.tool;
      } else {
        assert.equal(native.context, v2);
        assert.equal(native.context.tool, v2.tool);
        assert.equal(native.context.tool.read(), "v2");
        assert.equal(options, v2Options);
        // @ts-expect-error V1 method is not a V2 property.
        void native.context.read;
      }
      assert.equal(Object.isFrozen(native.context), false);
      return { lifecycleCleanup() { disposed += 1; } };
    },
  });
  const [v1Hooks, v2Cleanup] = await Promise.all([
    plugin.server(v1, v1Options),
    plugin.setup(v2),
  ]);
  assert.equal(activations.length, 2);
  assert.ok(activations.includes(v1));
  assert.ok(activations.includes(v2));
  assert.equal(disposed, 0);
  await (v1Hooks as { dispose(): Promise<void> }).dispose();
  await v2Cleanup?.();
  await v2Cleanup?.();
  assert.equal(disposed, 2);
}

async function testLegacyShape(): Promise<void> {
  const seen: OpenCodeServerBindingsContext[] = [];
  const legacyFactory: OpenCodeServerBindingsFactory = (context) => {
    assert.deepEqual(Object.keys(context), ["options"]);
    assert.equal("native" in context, false);
    seen.push(context);
    return {};
  };
  // Old factory remains callable with the original context type.
  await legacyFactory({ options: "direct" });
  const plugin = createOpenCodeServerPlugin({
    id: "legacy-context-probe",
    requiredCapabilities: [],
    createBindings: legacyFactory,
  });
  await plugin.server({}, "v1");
  await (await plugin.setup({ options: "v2" }))?.();
  assert.deepEqual(seen.map((item) => item.options), ["direct", "v1", "v2"]);
}

async function testCapabilityCoexistence(): Promise<void> {
  const v1 = {
    client: { session: { async get() { return { data: { id: "session-1", directory: "/work" } }; } } },
  };
  const plugin = createOpenCodeServerPlugin<typeof v1, unknown>({
    id: "native-with-capability",
    nativeContext: true,
    requiredCapabilities: [CAPABILITIES.sessionInspection],
    async createBindings({ native, sessionInspection }) {
      assert.equal(native.generation, "v1");
      assert.equal(native.context, v1);
      assert.ok(sessionInspection);
      assert.equal((await sessionInspection.get("session-1")).id, "session-1");
      return {};
    },
  });
  await (await plugin.server(v1) as { dispose(): Promise<void> }).dispose();
}

async function testPreflightAndDefaults(): Promise<void> {
  let calls = 0;
  const plugin = createOpenCodeServerPlugin({
    id: "native-preflight",
    nativeContext: true,
    requiredCapabilities: [CAPABILITIES.workspaceRegistration],
    createBindings({ native }) {
      calls += 1;
      // @ts-expect-error Native SDK type is unknown without consumer type arguments.
      void native.context.tool;
      return {};
    },
  });
  await assert.rejects(async () => plugin.setup({}), UnsupportedCapabilityError);
  assert.equal(calls, 0);
  const invalid = {
    id: "invalid-native-static",
    nativeContext: true,
    requiredCapabilities: [],
    bindings: {},
  } as const;
  // Runtime guard for JavaScript/untyped callers, plus a compile-time check.
  assert.throws(() => {
    // @ts-expect-error Native context opt-in requires a binding factory.
    createOpenCodeServerPlugin(invalid);
  }, AdapterInitializationError);
  const invalidBoth = { ...invalid, createBindings: () => ({}) };
  assert.throws(() => createOpenCodeServerPlugin(invalidBoth as unknown as OpenCodeServerPluginOptions), AdapterInitializationError);
  const invalidMissing = { id: "missing", nativeContext: true, requiredCapabilities: [] };
  assert.throws(() => createOpenCodeServerPlugin(invalidMissing as unknown as OpenCodeServerPluginOptions), AdapterInitializationError);
}

await testNativeContext();
await testLegacyShape();
await testCapabilityCoexistence();
await testPreflightAndDefaults();
