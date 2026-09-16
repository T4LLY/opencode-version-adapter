import { CAPABILITIES } from "../../src/contract/capabilities.js";
import { InvalidHostContextError } from "../../src/contract/errors.js";
import {
  createV1RootSessionCreationCapability,
  createV1RootSessionCreator,
} from "../../src/adapters/v1/capabilities/root-session-creation.js";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function assertCreatesRootInRequestedWorkspace(): Promise<void> {
  let request: unknown;
  const creator = createV1RootSessionCreator({
    client: {
      session: {
        async create(input) {
          request = input;
          return { data: { id: "ses_root", workspaceID: "wrk_target", parentID: null } };
        },
      },
    },
  });

  const result = await creator.create({ workspaceId: "wrk_target" });
  assert(result.id === "ses_root", "root Session id must be returned");
  assert(result.workspaceId === "wrk_target", "canonical Workspace id must be preserved");
  assert(
    JSON.stringify(request) === JSON.stringify({
      query: { workspace: "wrk_target" },
      body: { workspaceID: "wrk_target" },
    }),
    "v1 Session creation must route and persist against the requested canonical Workspace",
  );
}

async function assertRejectsChildOrMismatchedSession(): Promise<void> {
  for (const data of [
    { id: "ses_child", workspaceID: "wrk_target", parentID: "ses_parent" },
    { id: "ses_wrong", workspaceID: "wrk_other", parentID: null },
  ]) {
    const creator = createV1RootSessionCreator({
      client: { session: { async create() { return { data }; } } },
    });
    let error: unknown;
    try {
      await creator.create({ workspaceId: "wrk_target" });
    } catch (caught) {
      error = caught;
    }
    assert(error instanceof TypeError, "unexpected Session identity must fail closed");
  }
}

function assertCapabilityValidatesHostContext(): void {
  const capability = createV1RootSessionCreationCapability();
  assert(capability.capability === CAPABILITIES.rootSessionCreation, "capability id must match");
  let error: unknown;
  try {
    capability.install({});
  } catch (caught) {
    error = caught;
  }
  assert(error instanceof InvalidHostContextError, "missing v1 Session API must fail invalid host context");
}

void (async () => {
  await assertCreatesRootInRequestedWorkspace();
  await assertRejectsChildOrMismatchedSession();
  assertCapabilityValidatesHostContext();
})();
