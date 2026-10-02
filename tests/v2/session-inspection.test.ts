import {
  createV2SessionInspectionCapability,
  createV2SessionInspector,
} from "../../src/adapters/v2/capabilities/session-inspection.js";
import { InvalidHostContextError } from "../../src/contract/errors.js";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function main(): Promise<void> {
  const calls: string[] = [];
  const inspector = createV2SessionInspector({
    session: {
      async get(input) {
        calls.push(input.sessionID);
        return {
          id: input.sessionID,
          parentID: "parent-v2",
          location: {
            directory: "C:/demand/workspace",
            workspaceID: "worktree-v2",
          },
        };
      },
    },
  });

  const session = await inspector.get("session-v2");
  assert(calls.join("|") === "session-v2", "v2 Session inspection must request the supplied id");
  assert(session.id === "session-v2", "v2 Session inspection must preserve id");
  assert(session.parentID === "parent-v2", "v2 Session inspection must preserve parent id");
  assert(
    session.directory === "C:/demand/workspace",
    "v2 Session inspection must expose the Session location directory",
  );
  assert(
    session.workspaceId === "worktree-v2",
    "v2 Session inspection must expose the location workspace id when present",
  );

  let mismatchRejected = false;
  try {
    await createV2SessionInspector({
      session: {
        async get() {
          return { id: "different", location: { directory: "C:/repo" } };
        },
      },
    }).get("requested");
  } catch (error) {
    mismatchRejected = error instanceof TypeError;
  }
  assert(mismatchRejected, "v2 Session inspection must reject mismatched ids");

  let invalidHost = false;
  try {
    await createV2SessionInspectionCapability().install({});
  } catch (error) {
    invalidHost = error instanceof InvalidHostContextError;
  }
  assert(invalidHost, "v2 Session inspection capability must fail closed without session.get");
}

void main();
