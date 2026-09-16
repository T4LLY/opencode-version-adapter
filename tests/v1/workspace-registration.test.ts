import { CAPABILITIES } from "../../src/contract/capabilities.js";
import { InvalidHostContextError } from "../../src/contract/errors.js";
import type {
  WorkspaceAdapter,
  WorkspaceCreationContext,
  WorkspaceInfo,
} from "../../src/contract/workspace-registration.js";
import {
  createV1WorkspaceRegistrationCapability,
  type V1WorkspaceAdapter,
} from "../../src/adapters/v1/capabilities/workspace-registration.js";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

const info: WorkspaceInfo = Object.freeze({
  id: "workspace-1",
  type: "demand",
  name: "writer",
  branch: null,
  directory: null,
  extra: Object.freeze({ writeScope: ["src/*"] }),
  projectID: "project-1",
});

function createConsumerAdapter(
  events: string[],
  onCreate?: (context: WorkspaceCreationContext) => void,
): WorkspaceAdapter {
  return {
    name: "Demand Workspace",
    description: "Isolated demand-runtime Writer workspace",
    configure(input) {
      assert(input === info, "configure must receive the original WorkspaceInfo");
      events.push("configure");
      return Object.freeze({ ...input, directory: "/tmp/workspace-1" });
    },
    async create(input, context) {
      assert(input === info, "create must receive the original WorkspaceInfo");
      onCreate?.(context);
      events.push("create");
    },
    async remove(input) {
      assert(input === info, "remove must receive the original WorkspaceInfo");
      events.push("remove");
    },
    target(input) {
      assert(input === info, "target must receive the original WorkspaceInfo");
      events.push("target");
      return { type: "local", directory: "/tmp/workspace-1" };
    },
  };
}

async function assertRegistrationAndLifecycleMapping(): Promise<void> {
  const events: string[] = [];
  let registeredType: string | undefined;
  let registeredAdapter: V1WorkspaceAdapter | undefined;
  let creation: WorkspaceCreationContext | undefined;
  const capability = createV1WorkspaceRegistrationCapability({
    type: "demand",
    adapter: createConsumerAdapter(events, (context) => {
      creation = context;
    }),
  });

  const cleanup = await capability.install({
    directory: "/repo/packages/app",
    worktree: "/repo",
    experimental_workspace: {
      register(type, adapter) {
        registeredType = type;
        registeredAdapter = adapter;
        events.push("register");
      },
    },
  });

  assert(
    capability.capability === CAPABILITIES.workspaceRegistration,
    "v1 Workspace registration must identify the shared capability",
  );
  assert(registeredType === "demand", "v1 must preserve the exact Workspace type");
  assert(registeredAdapter !== undefined, "v1 must register one native adapter");
  assert(
    cleanup === undefined,
    "v1 Workspace registration must not fabricate an unregister cleanup",
  );

  const configured = await registeredAdapter.configure(info);
  assert(
    configured.directory === "/tmp/workspace-1",
    "configure result must pass through unchanged",
  );

  const sourceWorkspace = Object.freeze({ ...info, id: "source-workspace" });
  await registeredAdapter.create(
    info,
    { OPENCODE_WORKSPACE_ID: "workspace-1" },
    sourceWorkspace,
  );
  assert(creation !== undefined, "create must receive normalized source context");
  assert(
    creation.hostDirectory === "/repo/packages/app" && creation.hostWorktree === "/repo",
    "v1 must expose the host activation directory and worktree",
  );
  assert(
    creation.sourceWorkspace === sourceWorkspace,
    "v1 must preserve an explicitly supplied native source Workspace",
  );
  const target = await registeredAdapter.target(info);
  await registeredAdapter.remove(info);

  assert(
    target.type === "local" && target.directory === "/tmp/workspace-1",
    "local Workspace target must pass through unchanged",
  );
  assert(
    events.join("|") === "register|configure|create|target|remove",
    "v1 wrapper must expose only the approved consumer lifecycle in host order",
  );
}

async function assertMissingNativeSourceIsNotFabricated(): Promise<void> {
  let registeredAdapter: V1WorkspaceAdapter | undefined;
  let creation: WorkspaceCreationContext | undefined;
  const capability = createV1WorkspaceRegistrationCapability({
    type: "demand",
    adapter: createConsumerAdapter([], (context) => {
      creation = context;
    }),
  });

  await capability.install({
    directory: "/repo/packages/app",
    worktree: "/repo",
    experimental_workspace: {
      register(_type, adapter) {
        registeredAdapter = adapter;
      },
    },
  });

  assert(registeredAdapter !== undefined, "v1 must register the native adapter");
  await registeredAdapter.create(info, {});
  assert(creation !== undefined, "create must receive normalized source context");
  assert(
    creation.sourceWorkspace === undefined,
    "v1 must not fabricate a source Workspace when the native host omits `from`",
  );
}

async function assertMissingRegistryFailsClosed(): Promise<void> {
  const capability = createV1WorkspaceRegistrationCapability({
    type: "demand",
    adapter: createConsumerAdapter([]),
  });

  let error: unknown;
  try {
    await capability.install({});
  } catch (caught) {
    error = caught;
  }

  assert(
    error instanceof InvalidHostContextError,
    "missing experimental_workspace registry must fail as invalid host context",
  );
}

async function assertMissingHostPathsFailAtCreate(): Promise<void> {
  let registeredAdapter: V1WorkspaceAdapter | undefined;
  const capability = createV1WorkspaceRegistrationCapability({
    type: "demand",
    adapter: createConsumerAdapter([]),
  });

  await capability.install({
    experimental_workspace: {
      register(_type, adapter) {
        registeredAdapter = adapter;
      },
    },
  });

  assert(registeredAdapter !== undefined, "v1 must register the native adapter");

  let error: unknown;
  try {
    await registeredAdapter.create(info, {});
  } catch (caught) {
    error = caught;
  }

  assert(
    error instanceof InvalidHostContextError,
    "workspace creation must fail closed when v1 host directory/worktree context is unavailable",
  );
}

function assertInvalidTypeRejectedBeforeHostMutation(): void {
  let error: unknown;
  try {
    createV1WorkspaceRegistrationCapability({
      type: "   ",
      adapter: createConsumerAdapter([]),
    });
  } catch (caught) {
    error = caught;
  }

  assert(error instanceof TypeError, "blank Workspace type must be rejected");
}

void (async () => {
  await assertRegistrationAndLifecycleMapping();
  await assertMissingNativeSourceIsNotFabricated();
  await assertMissingRegistryFailsClosed();
  await assertMissingHostPathsFailAtCreate();
  assertInvalidTypeRejectedBeforeHostMutation();
})();
