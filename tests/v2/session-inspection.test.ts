import {
  createV2SessionInspectionCapability,
  createV2SessionInspector,
} from "../../src/adapters/v2/capabilities/session-inspection.js";
import { InvalidHostContextError } from "../../src/contract/errors.js";
import { SessionNotFoundError } from "../../src/contract/session-inspection.js";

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

  const noWorkspace = await createV2SessionInspector({
    session: {
      async get(input) {
        return {
          id: input.sessionID,
          parentID: "",
          directory: "C:/wrong-level",
          location: { directory: "C:/repo/subdirectory", workspaceID: "" },
        };
      },
    },
  }).get("child-v2");
  assert(noWorkspace.directory === "C:/repo/subdirectory", "v2 must read the directory from location, not top-level");
  assert(noWorkspace.workspaceId === undefined, "v2 must not invent a workspace id from a directory");
  assert(noWorkspace.parentID === undefined, "v2 must omit an empty parent id");

  const noLocation = await createV2SessionInspector({
    session: { async get(input) { return { id: input.sessionID }; } },
  }).get("orphan-v2");
  assert(noLocation.directory === undefined, "v2 must not fabricate a Session directory");
  assert(noLocation.workspaceId === undefined, "v2 must not fabricate a worktree identity");

  let invalidHost = false;
  try {
    await createV2SessionInspectionCapability().install({});
  } catch (error) {
    invalidHost = error instanceof InvalidHostContextError;
  }
  assert(invalidHost, "v2 Session inspection capability must fail closed without session.get");

  const missingError = { _tag: "Session.NotFoundError", sessionID: "deleted" };
  const missing = createV2SessionInspector({ session: { async get() { throw missingError; } } });
  await Promise.resolve(missing.get("deleted")).then(
    () => { throw new Error("expected missing Session to reject"); },
    (error: unknown) => {
      assert(error instanceof SessionNotFoundError, "v2 tagged error must normalize");
      assert(error.sessionID === "deleted", "v2 missing Session id must be preserved");
      assert(error.cause === missingError, "v2 host error must be preserved");
    },
  );

  const namedError = { name: "Session.NotFoundError", sessionID: "deleted" };
  const named = createV2SessionInspector({ session: { async get() { throw namedError; } } });
  await Promise.resolve(named.get("deleted")).then(
    () => { throw new Error("expected named missing Session to reject"); },
    (error: unknown) => assert(error instanceof SessionNotFoundError, "v2 named Session error must normalize"),
  );

  for (const nativeError of [
    { _tag: "Session.NotFoundError", sessionID: "other" },
    { _tag: "Session.OperationUnavailableError", sessionID: "deleted" },
    new Error("Session not found"),
  ]) {
    const lookup = createV2SessionInspector({ session: { async get() { throw nativeError; } } });
    await Promise.resolve(lookup.get("deleted")).then(
      () => { throw new Error("expected failure to reject"); },
      (error: unknown) => assert(error === nativeError, "v2 other host failures must propagate unchanged"),
    );
  }
}

void main();
