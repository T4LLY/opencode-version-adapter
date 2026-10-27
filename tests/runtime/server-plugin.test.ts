import {
  CAPABILITIES,
  createOpenCodeServerPlugin,
  AdapterInitializationError,
  UnsupportedCapabilityError,
  type WorkspaceCreator,
} from "../../src/index.js";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

interface ModuleNamespace {
  readonly default?: unknown;
}

function selectLikeV1Loader(module: ModuleNamespace) {
  const value = module.default;
  if (value === null || typeof value !== "object") {
    throw new TypeError("v1 default export must be an object");
  }
  const server = Reflect.get(value, "server");
  if (typeof server !== "function") {
    throw new TypeError("v1 server export is missing");
  }
  return server as (context: unknown) => Promise<{ dispose: () => Promise<void> }>;
}

function selectLikeV2Loader(module: ModuleNamespace) {
  const value = module.default;
  if (value === null || typeof value !== "object") {
    throw new TypeError("v2 default export must be an object");
  }
  const id = Reflect.get(value, "id");
  const setup = Reflect.get(value, "setup");
  if (typeof id !== "string" || typeof setup !== "function") {
    throw new TypeError("v2 id/setup export is missing");
  }
  return { id, setup: setup as (context: unknown) => Promise<(() => Promise<void>) | void> };
}

async function assertOneDefaultExportSupportsBothLoaderShapes(): Promise<void> {
  let cleanupCount = 0;
  const plugin = createOpenCodeServerPlugin({
    id: "adapter-smoke",
    requiredCapabilities: [CAPABILITIES.serverLifecycle],
    bindings: {
      lifecycleCleanup() {
        cleanupCount += 1;
      },
    },
  });
  const module = { default: plugin };

  const v1 = selectLikeV1Loader(module);
  const v1Hooks = await v1({});
  assert(typeof v1Hooks.dispose === "function", "v1 loader must receive a dispose hook");
  await v1Hooks.dispose();
  assert(cleanupCount === 1, "v1 disposal must run consumer lifecycle cleanup");

  const v2 = selectLikeV2Loader(module);
  assert(v2.id === "adapter-smoke", "v2 loader must preserve the shared plugin id");
  const cleanup = await v2.setup({});
  assert(typeof cleanup === "function", "v2 loader must receive one cleanup owner");
  await cleanup?.();
  assert(Number(cleanupCount) === 2, "v2 cleanup must run consumer lifecycle cleanup");
}

async function assertBindingsCanBeCreatedFromHostOptions(): Promise<void> {
  const seen: unknown[] = [];
  const plugin = createOpenCodeServerPlugin({
    id: "adapter-options",
    requiredCapabilities: [CAPABILITIES.serverLifecycle],
    createBindings({ options }) {
      seen.push(options);
      return {};
    },
  });

  const v1 = selectLikeV1Loader({ default: plugin });
  const v1Hooks = await plugin.server({}, { retentionDays: 7 });
  await (v1Hooks as { dispose: () => Promise<void> }).dispose();

  const v2 = selectLikeV2Loader({ default: plugin });
  const cleanup = await v2.setup({ options: { retentionDays: 14 } });
  await cleanup?.();

  assert(
    JSON.stringify(seen) === JSON.stringify([{ retentionDays: 7 }, { retentionDays: 14 }]),
    "binding factory must receive generation-independent host options per activation",
  );
  void v1;
}


async function assertAsyncBindingFactoryIsAwaited(): Promise<void> {
  let released = false;
  const plugin = createOpenCodeServerPlugin({
    id: "async-bindings",
    requiredCapabilities: [CAPABILITIES.serverLifecycle],
    async createBindings() {
      await Promise.resolve();
      released = true;
      return {};
    },
  });

  await plugin.server({});
  assert(released, "server activation must await asynchronous binding construction");
}

async function assertSessionInspectorReachesBindingFactory(): Promise<void> {
  let inspected: unknown;
  const plugin = createOpenCodeServerPlugin({
    id: "session-inspection-v1",
    requiredCapabilities: [CAPABILITIES.sessionInspection],
    async createBindings({ sessionInspection }) {
      assert(sessionInspection !== undefined, "v1 binding factory must receive Session inspector");
      inspected = await sessionInspection.get("session-1");
      return {};
    },
  });

  await plugin.server({
    client: {
      session: {
        async get() {
          return { data: { id: "session-1", directory: "/work", workspaceID: "workspace-1" } };
        },
      },
    },
  });
  assert(
    inspected !== undefined && Reflect.get(inspected as object, "workspaceId") === "workspace-1",
    "Session inspector must normalize canonical workspace identity",
  );
}

async function assertSessionTopologyReachesBindingFactory(): Promise<void> {
  let parentID: string | undefined;
  let childIDs: readonly string[] = [];
  const plugin = createOpenCodeServerPlugin({
    id: "session-topology-v1",
    requiredCapabilities: [CAPABILITIES.sessionTopology],
    async createBindings({ sessionTopology }) {
      assert(sessionTopology !== undefined, "v1 binding factory must receive Session topology");
      parentID = (await sessionTopology.get("session-child")).parentID;
      childIDs = (await sessionTopology.children("session-parent")).map((item) => item.id);
      return {};
    },
  });

  await plugin.server({
    client: {
      session: {
        async get() {
          return { data: { id: "session-child", parentID: "session-parent" } };
        },
        async children() {
          return { data: [{ id: "session-child", parentID: "session-parent" }] };
        },
      },
    },
  });

  assert(parentID === "session-parent", "Session topology must expose the direct parent");
  assert(
    JSON.stringify(childIDs) === JSON.stringify(["session-child"]),
    "Session topology must expose direct children",
  );
}

async function assertWorkspaceCreationControllerReachesBindingFactory(): Promise<void> {
  let request: unknown;
  let creator: WorkspaceCreator | undefined;
  const plugin = createOpenCodeServerPlugin({
    id: "workspace-create-v1",
    requiredCapabilities: [CAPABILITIES.workspaceCreation],
    createBindings({ workspaceCreation }) {
      assert(workspaceCreation !== undefined, "v1 binding factory must receive workspace creation");
      creator = workspaceCreation;
      return {};
    },
  });

  const hooks = await plugin.server({
    client: {
      _client: {
        async post(input: unknown) {
          request = input;
          return {
            data: {
              id: "workspace-created",
              type: "demand",
              name: "forked",
              branch: null,
              directory: null,
              extra: { handoff: "token-1" },
              projectID: "project-1",
            },
          };
        },
        async delete() {
          return { data: undefined };
        },
      },
    },
  });
  assert(creator !== undefined, "binding factory must retain a usable creator");
  const workspace = await creator.create({
    type: "demand",
    extra: { handoff: "token-1" },
  });
  await (hooks as { dispose: () => Promise<void> }).dispose();

  assert(workspace.id === "workspace-created", "creator must return canonical Workspace info");
  assert(
    request !== null &&
      typeof request === "object" &&
      Reflect.get(request, "url") === "/experimental/workspace",
    "workspace creation must use the v1 host route",
  );
}

async function assertWorkspaceCreationRequiresBindingFactoryOnV1(): Promise<void> {
  const plugin = createOpenCodeServerPlugin({
    id: "workspace-create-static-bindings",
    requiredCapabilities: [CAPABILITIES.workspaceCreation],
    bindings: {},
  });

  let error: unknown;
  try {
    await plugin.server({
      client: {
        _client: {
          async post() {
            throw new Error("not called");
          },
          async delete() {
            throw new Error("not called");
          },
        },
      },
    });
  } catch (caught) {
    error = caught;
  }
  assert(
    error instanceof AdapterInitializationError,
    "v1 workspace creation must require createBindings",
  );
}

async function assertV2WorkspaceCreationFailsBeforeBindingFactory(): Promise<void> {
  let factoryCalls = 0;
  const plugin = createOpenCodeServerPlugin({
    id: "workspace-create-v2",
    requiredCapabilities: [CAPABILITIES.workspaceCreation],
    createBindings() {
      factoryCalls += 1;
      return {};
    },
  });

  let error: unknown;
  try {
    await plugin.setup({});
  } catch (caught) {
    error = caught;
  }
  assert(error instanceof UnsupportedCapabilityError, "v2 workspace creation must fail unsupported");
  assert(factoryCalls === 0, "unsupported v2 capability must fail before binding construction");
}


async function assertV1RootSessionCreationFailsBeforeBindingFactory(): Promise<void> {
  let factoryCalls = 0;
  let createCalls = 0;
  const plugin = createOpenCodeServerPlugin({
    id: "root-session-create-v1",
    requiredCapabilities: [CAPABILITIES.rootSessionCreation],
    createBindings() {
      factoryCalls += 1;
      return {};
    },
  });

  let error: unknown;
  try {
    await plugin.server({
      client: {
        session: {
          async create() {
            createCalls += 1;
            return { data: { id: "ses_root", workspaceID: "wrk_target", parentID: null } };
          },
        },
      },
    });
  } catch (caught) {
    error = caught;
  }

  assert(error instanceof UnsupportedCapabilityError, "v1 root Session creation must fail unsupported");
  assert(factoryCalls === 0, "unsupported v1 root Session creation must fail before binding construction");
  assert(createCalls === 0, "unsupported v1 root Session creation must fail before invoking the host API");
}

async function assertV2RootSessionCreationFailsBeforeBindingFactory(): Promise<void> {
  let factoryCalls = 0;
  const plugin = createOpenCodeServerPlugin({
    id: "root-session-create-v2",
    requiredCapabilities: [CAPABILITIES.rootSessionCreation],
    createBindings() {
      factoryCalls += 1;
      return {};
    },
  });

  let error: unknown;
  try {
    await plugin.setup({});
  } catch (caught) {
    error = caught;
  }
  assert(error instanceof UnsupportedCapabilityError, "v2 root Session creation must fail unsupported");
  assert(factoryCalls === 0, "unsupported v2 capability must fail before binding construction");
}

async function assertV2CustomToolRegistrationRunsThroughServerFactory(): Promise<void> {
  let addedName: string | undefined;
  let disposeCalls = 0;
  const plugin = createOpenCodeServerPlugin({
    id: "custom-tool-v2",
    requiredCapabilities: [CAPABILITIES.customToolRegistration],
    bindings: {
      customToolRegistration: {
        ping: {
          description: "ping",
          args: { value: { type: "string", minLength: 1 } },
          async execute(args) {
            return String(args.value);
          },
        },
      },
    },
  });

  const cleanup = await plugin.setup({
    tool: {
      async transform(callback: (editor: { add(tool: { name: string }): void }) => void) {
        callback({
          add(tool) {
            addedName = tool.name;
          },
        });
        return {
          dispose() {
            disposeCalls += 1;
          },
        };
      },
    },
  });

  assert(addedName === "ping", "v2 server factory must install shared custom tools through tool.transform");
  await cleanup?.();
  assert(disposeCalls === 1, "v2 server cleanup must dispose the custom-tool transform");
}

async function assertV2NamespaceDoesNotChangeV1Names(): Promise<void> {
  const plugin = createOpenCodeServerPlugin({
    id: "namespaced-tools",
    requiredCapabilities: [CAPABILITIES.customToolRegistration],
    v2ToolNamespace: { name: "resource", description: "Resource operations" },
    bindings: {
      customToolRegistration: {
        store: { description: "store", args: {}, execute: () => "stored" },
      },
    },
  });

  const v1 = await plugin.server({}) as { tool?: Record<string, unknown>; dispose(): Promise<void> };
  assert(v1.tool?.store !== undefined, "v1 must keep the unprefixed tool name");
  assert(v1.tool?.resource_store === undefined, "v1 must ignore v2 namespace configuration");
  await v1.dispose();

  let namespaceCalled = 0;
  let effectiveName = "";
  const cleanup = await plugin.setup({
    tool: {
      transform(callback: (editor: {
        namespace(input: { name: string; description: string }): void;
        add(input: { name: string; options?: { namespace?: string; codemode?: boolean } }): void;
      }) => void) {
        let namespace = "";
        callback({
          namespace(input) {
            namespaceCalled++;
            namespace = input.name;
            assert(input.description === "Resource operations", "v2 must preserve the namespace description");
          },
          add(input) {
            assert(input.options?.codemode === false, "v2 must preserve direct tool execution");
            assert(input.options?.namespace === namespace, "v2 must pass namespace through native options");
            effectiveName = `${namespace}_${input.name}`;
          },
        });
        return { dispose() {} };
      },
    },
  });
  assert(namespaceCalled === 1 && effectiveName === "resource_store", "v2 must register the namespaced tool");
  await cleanup?.();
}

async function assertSessionNotificationDeliveryReachesBindingFactory(): Promise<void> {
  const v1Calls: unknown[] = [];
  const v1Plugin = createOpenCodeServerPlugin({
    id: "session-notification-v1",
    requiredCapabilities: [CAPABILITIES.sessionNotificationDelivery],
    async createBindings({ sessionNotificationDelivery }) {
      assert(sessionNotificationDelivery !== undefined, "v1 binding factory must receive Session notification delivery");
      assert(sessionNotificationDelivery.busySteer === "best-effort", "v1 busy steer must expose its upstream limitation");
      assert(sessionNotificationDelivery.queue === undefined, "v1 must not fabricate queue delivery");
      await sessionNotificationDelivery.steer({ sessionID: "session-v1", text: "complete" });
      return {};
    },
  });
  await v1Plugin.server({
    client: {
      session: {
        async promptAsync(input: unknown) {
          v1Calls.push(input);
          return { data: undefined };
        },
      },
    },
  });
  assert(v1Calls.length === 1, "v1 controller supplied to createBindings must remain usable");

  const v2Calls: unknown[] = [];
  const v2Plugin = createOpenCodeServerPlugin({
    id: "session-notification-v2",
    requiredCapabilities: [CAPABILITIES.sessionNotificationDelivery],
    async createBindings({ sessionNotificationDelivery }) {
      assert(sessionNotificationDelivery !== undefined, "v2 binding factory must receive Session notification delivery");
      assert(sessionNotificationDelivery.busySteer === "guaranteed", "v2 busy steer must expose native inbox semantics");
      assert(sessionNotificationDelivery.queue !== undefined, "v2 must expose native queue delivery");
      await sessionNotificationDelivery.steer({ sessionID: "session-v2", text: "steer" });
      await sessionNotificationDelivery.queue?.({ sessionID: "session-v2", text: "queue" });
      return {};
    },
  });
  await v2Plugin.setup({
    session: {
      async synthetic(input: unknown) {
        v2Calls.push(input);
      },
    },
  });
  assert(v2Calls.length === 2, "v2 controller supplied to createBindings must support steer and queue");
}

async function assertSessionNotificationDeliveryRequiresBindingFactory(): Promise<void> {
  const plugin = createOpenCodeServerPlugin({
    id: "session-notification-static-bindings",
    requiredCapabilities: [CAPABILITIES.sessionNotificationDelivery],
    bindings: {},
  });

  let v1Error: unknown;
  try {
    await plugin.server({
      client: {
        session: {
          async promptAsync() {
            return { data: undefined };
          },
        },
      },
    });
  } catch (caught) {
    v1Error = caught;
  }
  assert(v1Error instanceof AdapterInitializationError, "v1 Session notification delivery must require createBindings");

  let v2Error: unknown;
  try {
    await plugin.setup({
      session: {
        async synthetic() {},
      },
    });
  } catch (caught) {
    v2Error = caught;
  }
  assert(v2Error instanceof AdapterInitializationError, "v2 Session notification delivery must require createBindings");
}

async function assertGenerationSupportDifferenceNeedsNoConsumerBranch(): Promise<void> {
  let registered = false;
  const plugin = createOpenCodeServerPlugin({
    id: "workspace-only-on-v1",
    requiredCapabilities: [CAPABILITIES.workspaceRegistration],
    bindings: {
      workspaceRegistration: {
        type: "demand",
        adapter: {
          name: "Demand",
          description: "Demand",
          configure(info) {
            return info;
          },
          create() {},
          remove() {},
          target() {
            return { type: "local", directory: "/tmp/demand" };
          },
        },
      },
    },
  });
  const module = { default: plugin };

  const v1 = selectLikeV1Loader(module);
  const hooks = await v1({
    experimental_workspace: {
      register(type: string) {
        registered = type === "demand";
      },
    },
  });
  assert(registered, "v1 host selection must activate the native workspace mapping");
  await hooks.dispose();

  const v2 = selectLikeV2Loader(module);
  let error: unknown;
  try {
    await v2.setup({});
  } catch (caught) {
    error = caught;
  }
  assert(
    error instanceof UnsupportedCapabilityError,
    "the same export must fail closed when the selected generation cannot provide a required capability",
  );
}

void (async () => {
  await assertOneDefaultExportSupportsBothLoaderShapes();
  await assertBindingsCanBeCreatedFromHostOptions();
  await assertAsyncBindingFactoryIsAwaited();
  await assertSessionInspectorReachesBindingFactory();
  await assertSessionTopologyReachesBindingFactory();
  await assertWorkspaceCreationControllerReachesBindingFactory();
  await assertWorkspaceCreationRequiresBindingFactoryOnV1();
  await assertV2WorkspaceCreationFailsBeforeBindingFactory();
  await assertV1RootSessionCreationFailsBeforeBindingFactory();
  await assertV2RootSessionCreationFailsBeforeBindingFactory();
  await assertV2CustomToolRegistrationRunsThroughServerFactory();
  await assertV2NamespaceDoesNotChangeV1Names();
  await assertSessionNotificationDeliveryReachesBindingFactory();
  await assertSessionNotificationDeliveryRequiresBindingFactory();
  await assertGenerationSupportDifferenceNeedsNoConsumerBranch();
})();
