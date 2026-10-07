import { createV1SessionInspector } from "../../src/adapters/v1/capabilities/session-inspection.js";
import { SessionNotFoundError } from "../../src/contract/session-inspection.js";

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

  const missingBody = { name: "NotFoundError" };
  const missing = createV1SessionInspector({ client: { session: { async get() {
    return { data: undefined, error: missingBody, response: { status: 404 } };
  } } } });
  await Promise.resolve(missing.get("deleted")).then(
    () => { throw new Error("expected missing Session to reject"); },
    (error: unknown) => {
      assert(error instanceof SessionNotFoundError, "v1 HTTP 404 must normalize");
      assert(error.sessionID === "deleted", "missing Session id must be preserved");
      assert(error.cause === missingBody, "v1 host error must be preserved");
    },
  );

  const embedded404 = createV1SessionInspector({ client: { session: { async get() {
    return { error: { status: 404, name: "NotFoundError" }, data: undefined };
  } } } });
  await Promise.resolve(embedded404.get("deleted")).then(
    () => { throw new Error("expected error envelope 404 to reject"); },
    (error: unknown) => assert(error instanceof SessionNotFoundError, "v1 error.status 404 must normalize"),
  );

  const unavailable = { error: { status: 503 }, response: { status: 503 } };
  const fail = createV1SessionInspector({ client: { session: { async get() { return unavailable; } } } });
  await Promise.resolve(fail.get("deleted")).then(
    () => { throw new Error("expected other error response to reject"); },
    (error: unknown) => {
      assert(error instanceof Error && !(error instanceof SessionNotFoundError), "v1 non-404 envelope must not normalize");
      assert(error.cause === unavailable.error, "v1 non-404 must preserve native error cause");
    },
  );

  const thrown404 = { status: 404, message: "missing" };
  const throwing = createV1SessionInspector({ client: { session: { async get() { throw thrown404; } } } });
  await Promise.resolve(throwing.get("deleted")).then(
    () => { throw new Error("expected thrown 404 to reject"); },
    (error: unknown) => {
      assert(error instanceof SessionNotFoundError, "v1 thrown 404 must normalize");
      assert(error.cause === thrown404, "v1 rejection must retain host cause");
    },
  );

  for (const nativeError of [{ status: 503 }, new Error("Session not found")]) {
    const transient = createV1SessionInspector({ client: { session: { async get() { throw nativeError; } } } });
    await Promise.resolve(transient.get("deleted")).then(
      () => { throw new Error("expected transient failure to reject"); },
      (error: unknown) => assert(error === nativeError, "unconfirmed absence must preserve original error"),
    );
  }
}

void main();
