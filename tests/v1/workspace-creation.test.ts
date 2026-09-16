import { CAPABILITIES } from "../../src/contract/capabilities.js";
import { InvalidHostContextError } from "../../src/contract/errors.js";
import type { WorkspaceInfo } from "../../src/contract/workspace-registration.js";
import {
  createV1WorkspaceCreationCapability,
  createV1WorkspaceCreator,
} from "../../src/adapters/v1/capabilities/workspace-creation.js";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const created: WorkspaceInfo = Object.freeze({
  id: "workspace-created",
  type: "demand",
  name: "forked",
  branch: null,
  directory: null,
  extra: Object.freeze({ handoff: "token-1" }),
  projectID: "project-1",
});

async function assertCreationUsesConfiguredSdkTransport(): Promise<void> {
  let request: unknown;
  const creator = createV1WorkspaceCreator({
    client: {
      _client: {
        async post(input: unknown) {
          request = input;
          return { data: created };
        },
      },
    },
  });

  const result = await creator.create({
    type: "demand",
    extra: { handoff: "token-1" },
  });

  assert(result.id === created.id, "creator must return canonical host Workspace info");
  assert(request !== null && typeof request === "object", "creator must issue one transport request");
  assert(
    Reflect.get(request, "url") === "/experimental/workspace",
    "v1 creator must use the canonical experimental Workspace route",
  );
  assert(
    JSON.stringify(Reflect.get(request, "body")) ===
      JSON.stringify({ type: "demand", branch: null, extra: { handoff: "token-1" } }),
    "v1 creator must normalize the shared request into the host payload",
  );
}

async function assertHostErrorIsNotDecodedAsWorkspace(): Promise<void> {
  const hostError = { name: "WorkspaceCreateError" };
  const creator = createV1WorkspaceCreator({
    client: {
      _client: {
        async post() {
          return { error: hostError };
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
}

function assertMissingTransportFailsClosed(): void {
  const capability = createV1WorkspaceCreationCapability();
  assert(
    capability.capability === CAPABILITIES.workspaceCreation,
    "workspace creation mapping must identify the shared capability",
  );

  let error: unknown;
  try {
    capability.install({ client: {} });
  } catch (caught) {
    error = caught;
  }
  assert(
    error instanceof InvalidHostContextError,
    "missing SDK transport must fail as invalid host context",
  );
}

void (async () => {
  await assertCreationUsesConfiguredSdkTransport();
  await assertHostErrorIsNotDecodedAsWorkspace();
  assertMissingTransportFailsClosed();
})();
