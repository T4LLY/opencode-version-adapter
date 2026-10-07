import { CAPABILITIES } from "../../../contract/capabilities.js";
import { InvalidHostContextError } from "../../../contract/errors.js";
import {
  SessionNotFoundError,
  type SessionInfo,
  type SessionInspector,
} from "../../../contract/session-inspection.js";
import type { V2CapabilityAdapter } from "../adapter.js";
import {
  isRecord,
  optionalNonEmptyString,
  requiredString,
} from "../host-data.js";

/** Narrow structural subset of the v2 Session domain required for lookup. */
export interface V2SessionInspectionContext {
  readonly session?: {
    get?(input: { readonly sessionID: string }): Promise<unknown>;
  };
}

function sessionGet(context: V2SessionInspectionContext) {
  const session = context.session;
  if (session === undefined || typeof session.get !== "function") {
    throw new InvalidHostContextError(
      "OpenCode v2 Session inspection requires context.session.get",
    );
  }
  return session.get.bind(session);
}

/** v2.0.3 exposes a tagged Session.NotFoundError with the requested ID. */
function isSessionNotFound(value: unknown, sessionID: string): boolean {
  return isRecord(value)
    && (value._tag === "Session.NotFoundError" || value.name === "Session.NotFoundError")
    && value.sessionID === sessionID;
}

export function toV2SessionInfo(value: unknown, requestedId?: string): SessionInfo {
  if (!isRecord(value)) {
    throw new TypeError("OpenCode v2 Session lookup response is not an object");
  }
  const id = requiredString(
    value.id,
    "OpenCode v2 Session lookup response has invalid id",
  );
  if (requestedId !== undefined && id !== requestedId) {
    throw new TypeError("OpenCode v2 Session lookup response has unexpected id");
  }

  const parentID = optionalNonEmptyString(value.parentID);
  const location = isRecord(value.location) ? value.location : undefined;
  const directory = optionalNonEmptyString(location?.directory);
  const workspaceId = optionalNonEmptyString(location?.workspaceID);
  return Object.freeze({
    id,
    ...(parentID === undefined ? {} : { parentID }),
    ...(directory === undefined ? {} : { directory }),
    ...(workspaceId === undefined ? {} : { workspaceId }),
  });
}

/** Build a generation-independent read-only Session inspector for v2. */
export function createV2SessionInspector(
  context: V2SessionInspectionContext,
): SessionInspector {
  const get = sessionGet(context);
  return Object.freeze({
    async get(sessionID: string): Promise<SessionInfo> {
      requiredString(sessionID, "Session id must be a non-empty string");
      try {
        return toV2SessionInfo(await get({ sessionID }), sessionID);
      } catch (error) {
        if (isSessionNotFound(error, sessionID)) {
          throw new SessionNotFoundError(sessionID, { cause: error });
        }
        throw error;
      }
    },
  });
}

/** Validate the generation-local Session API before the capability commits. */
export function createV2SessionInspectionCapability(): V2CapabilityAdapter<V2SessionInspectionContext> {
  return {
    capability: CAPABILITIES.sessionInspection,
    install(context) {
      createV2SessionInspector(context);
    },
  };
}
