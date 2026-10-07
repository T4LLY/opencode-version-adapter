import { InvalidHostContextError } from "../../../contract/errors.js";
import {
  SessionNotFoundError,
  type SessionInfo,
  type SessionInspector,
} from "../../../contract/session-inspection.js";
import { isRecord, unwrapV1ResponseData } from "../host-response.js";

export interface V1SessionInspectionContext {
  readonly client?: {
    readonly session?: {
      get?(options: { readonly path: { readonly id: string } }): Promise<unknown>;
    };
  };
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

/** Recognize only an explicit HTTP 404 from the Session get endpoint. */
function isNotFoundStatus(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (value.status === 404) return true;
  return isRecord(value.response) && value.response.status === 404;
}

export function toV1SessionInfo(value: unknown, requestedId?: string): SessionInfo {
  if (!isRecord(value)) {
    throw new TypeError("OpenCode v1 Session lookup response is not an object");
  }
  const id = value.id;
  if (typeof id !== "string" || id.trim() === "") {
    throw new TypeError("OpenCode v1 Session lookup response has invalid id");
  }
  if (requestedId !== undefined && id !== requestedId) {
    throw new TypeError("OpenCode v1 Session lookup response has unexpected id");
  }
  const parentID = value.parentID;
  const directory = value.directory;
  const workspaceID = value.workspaceID;
  return Object.freeze({
    id,
    ...(typeof parentID === "string" && parentID.trim() !== "" ? { parentID } : {}),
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
      try {
        const response = await get({ path: { id: sessionID } });
        if (isRecord(response) && response.error != null && (isNotFoundStatus(response) || isNotFoundStatus(response.error))) {
          throw new SessionNotFoundError(sessionID, { cause: response.error });
        }
        return toV1SessionInfo(
          unwrapV1ResponseData(response, "OpenCode v1 Session lookup failed"),
          sessionID,
        );
      } catch (error) {
        if (isNotFoundStatus(error)) {
          throw new SessionNotFoundError(sessionID, { cause: error });
        }
        throw error;
      }
    },
  });
}
