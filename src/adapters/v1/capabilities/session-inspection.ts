import { InvalidHostContextError } from "../../../contract/errors.js";
import type { SessionInfo, SessionInspector } from "../../../contract/session-inspection.js";

export interface V1SessionInspectionContext {
  readonly client?: {
    readonly session?: {
      get?(options: { readonly path: { readonly id: string } }): Promise<unknown>;
    };
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

function sessionGet(context: V1SessionInspectionContext) {
  const session = context.client?.session;
  if (!isRecord(session)) {
    throw new InvalidHostContextError(
      "OpenCode v1 Session inspection requires PluginInput.client.session",
    );
  }
  const get = Reflect.get(session, "get");
  if (typeof get !== "function") {
    throw new InvalidHostContextError(
      "OpenCode v1 SDK client does not expose session.get",
    );
  }
  return (options: { readonly path: { readonly id: string } }) =>
    Reflect.apply(get, session, [options]) as Promise<unknown>;
}

function responseData(value: unknown): unknown {
  if (!isRecord(value)) return value;
  if (value.error !== undefined && value.error !== null) {
    throw new Error("OpenCode v1 Session lookup failed", { cause: value.error });
  }
  return "data" in value ? value.data : value;
}

function toSessionInfo(value: unknown, requestedId: string): SessionInfo {
  if (!isRecord(value)) {
    throw new TypeError("OpenCode v1 Session lookup response is not an object");
  }
  const id = value.id;
  if (typeof id !== "string" || id.trim() === "" || id !== requestedId) {
    throw new TypeError("OpenCode v1 Session lookup response has unexpected id");
  }
  const directory = value.directory;
  const workspaceID = value.workspaceID;
  return Object.freeze({
    id,
    ...(typeof directory === "string" && directory.trim() !== "" ? { directory } : {}),
    ...(typeof workspaceID === "string" && workspaceID.trim() !== ""
      ? { workspaceId: workspaceID }
      : {}),
  });
}

/** Build a generation-independent read-only Session inspector for v1. */
export function createV1SessionInspector(
  context: V1SessionInspectionContext,
): SessionInspector {
  const get = sessionGet(context);
  return Object.freeze({
    async get(sessionID: string): Promise<SessionInfo> {
      if (typeof sessionID !== "string" || sessionID.trim() === "") {
        throw new TypeError("Session id must be a non-empty string");
      }
      return toSessionInfo(
        responseData(await get({ path: { id: sessionID } })),
        sessionID,
      );
    },
  });
}
