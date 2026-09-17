import { createV1SessionInspector } from "../../src/adapters/v1/capabilities/session-inspection.js";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function main(): Promise<void> {
  let request: unknown;
  const inspector = createV1SessionInspector({
    client: {
      session: {
        async get(input) {
          request = input;
          return { data: { id: "session-1", directory: "/work", workspaceID: "workspace-1" } };
        },
      },
    },
  });

  const result = await inspector.get("session-1");
  assert(result.id === "session-1", "session identity must be preserved");
  assert(result.directory === "/work", "directory must be normalized");
  assert(result.workspaceId === "workspace-1", "workspaceID must normalize to workspaceId");
  assert(JSON.stringify(request) === JSON.stringify({ path: { id: "session-1" } }), "native lookup shape must be preserved");
}

void main();
