import { CAPABILITIES } from "../../src/contract/capabilities.js";
import { InvalidHostContextError } from "../../src/contract/errors.js";
import { WorkspaceCreationRollbackError } from "../../src/contract/workspace-creation.js";
import type { WorkspaceInfo } from "../../src/contract/workspace-registration.js";
import {
  createV1WorkspaceCreationCapability,
  createV1WorkspaceCreator,
} from "../../src/adapters/v1/capabilities/workspace-creation.js";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function workspaceInfo(id: string): WorkspaceInfo {
  return Object.freeze({
    id,
    type: "demand",
    name: "forked",
    branch: null,
    directory: null,
    extra: Object.freeze({ handoff: "token-1" }),
    projectID: "project-1",
  });
}

async function assertCreationUsesConfiguredSdkTransport(): Promise<void> {
  let request: unknown;
  let removalCalls = 0;
  const creator = createV1WorkspaceCreator({
    client: {
      _client: {
        async post(input: unknown) {
          request = input;
          const body = Reflect.get(input as object, "body") as object;
          return { data: workspaceInfo(Reflect.get(body, "id") as string) };
        },
        async delete() {
          removalCalls += 1;
        },
      },
    },
  });

  const result = await creator.create({
    type: "demand",
    extra: { handoff: "token-1" },
  });

  assert(result.id.startsWith("wrk_"), "creator must allocate a v1 Workspace id");
  assert(request !== null && typeof request === "object", "creator must issue one transport request");
  assert(
    Reflect.get(request, "url") === "/experimental/workspace",
    "v1 creator must use the canonical experimental Workspace route",
  );
  const body = Reflect.get(request, "body");
  assert(body !== null && typeof body === "object", "create request must contain a body");
  assert(Reflect.get(body, "id") === result.id, "host payload must use the allocated Workspace id");
  assert(Reflect.get(body, "type") === "demand", "host payload must preserve Workspace type");
  assert(Reflect.get(body, "branch") === null, "host payload must normalize missing branch to null");
  assert(
    JSON.stringify(Reflect.get(body, "extra")) === JSON.stringify({ handoff: "token-1" }),
    "host payload must preserve opaque extra",
  );
  assert(removalCalls === 0, "successful creation must not trigger rollback removal");
}

async function assertExplicitRemovalUsesConfiguredSdkTransport(): Promise<void> {
  let request: unknown;
  const creator = createV1WorkspaceCreator({
    client: {
      _client: {
        async post() {
          throw new Error("not called");
        },
        async delete(input: unknown) {
          request = input;
          return { data: undefined };
        },
      },
    },
  });

  await creator.remove("wrk_explicit-removal");

  assert(request !== null && typeof request === "object", "remove must issue one transport request");
  assert(
    Reflect.get(request, "url") === "/experimental/workspace/wrk_explicit-removal",
    "v1 removal must use the canonical experimental Workspace route",
  );
}

async function assertHostCreateErrorRollsBackPersistedWorkspace(): Promise<void> {
  const hostError = { name: "WorkspaceCreateError" };
  let submittedId: string | undefined;
  let removedId: string | undefined;
  const creator = createV1WorkspaceCreator({
    client: {
      _client: {
        async post(input: unknown) {
          const body = Reflect.get(input as object, "body") as object;
          submittedId = Reflect.get(body, "id") as string;
          return { error: hostError };
        },
        async delete(input: unknown) {
          const url = Reflect.get(input as object, "url") as string;
          removedId = url.slice(url.lastIndexOf("/") + 1);
          return { data: undefined };
        },
      },
    },
  });

  let error: unknown;
  try {
    await creator.create({ type: "demand" });
  } catch (caught) {
    error = caught;
  }
  assert(error instanceof Error, "host creation failure must reject");
  assert(error.cause === hostError, "host creation failure must preserve its cause");
  assert(submittedId !== undefined, "create attempt must submit an allocated Workspace id");
  assert(removedId === submittedId, "rollback must remove the same Workspace id submitted to create");
}

async function assertRollbackFailurePreservesBothFailures(): Promise<void> {
  const hostError = { name: "WorkspaceCreateError" };
  const rollbackError = { name: "WorkspaceRemoveError" };
  const creator = createV1WorkspaceCreator({
    client: {
      _client: {
        async post() {
          return { error: hostError };
        },
        async delete() {
          return { error: rollbackError };
        },
      },
    },
  });

  let error: unknown;
  try {
    await creator.create({ type: "demand" });
  } catch (caught) {
    error = caught;
  }
  assert(
    error instanceof WorkspaceCreationRollbackError,
    "double failure must reject as a shared workspace rollback failure",
  );
  assert(error.workspaceId.startsWith("wrk_"), "rollback failure must expose the affected canonical Workspace id");
  assert(error.errors.length === 2, "rollback failure must retain both failures");
  const createFailure = error.errors[0];
  const removeFailure = error.errors[1];
  assert(createFailure instanceof Error && createFailure.cause === hostError, "create failure must be retained");
  assert(removeFailure instanceof Error && removeFailure.cause === rollbackError, "rollback failure must be retained");
}

async function assertExplicitRemovalHostErrorIsPreserved(): Promise<void> {
  const hostError = { name: "WorkspaceRemoveError" };
  const creator = createV1WorkspaceCreator({
    client: {
      _client: {
        async post() {
          throw new Error("not called");
        },
        async delete() {
          return { error: hostError };
        },
      },
    },
  });

  let error: unknown;
  try {
    await creator.remove("wrk_remove-error");
  } catch (caught) {
    error = caught;
  }
  assert(error instanceof Error, "host removal failure must reject");
  assert(error.cause === hostError, "host removal failure must preserve its cause");
}

function assertMissingTransportFailsClosed(): void {
  const capability = createV1WorkspaceCreationCapability();
  assert(
    capability.capability === CAPABILITIES.workspaceCreation,
    "workspace creation mapping must identify the shared capability",
  );

  let error: unknown;
  try {
    capability.install({ client: { _client: { async post() {} } } });
  } catch (caught) {
    error = caught;
  }
  assert(
    error instanceof InvalidHostContextError,
    "missing SDK lifecycle transport must fail as invalid host context",
  );
}

void (async () => {
  await assertCreationUsesConfiguredSdkTransport();
  await assertExplicitRemovalUsesConfiguredSdkTransport();
  await assertHostCreateErrorRollsBackPersistedWorkspace();
  await assertRollbackFailurePreservesBothFailures();
  await assertExplicitRemovalHostErrorIsPreserved();
  assertMissingTransportFailsClosed();
})();
