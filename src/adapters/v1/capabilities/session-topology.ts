import { InvalidHostContextError } from "../../../contract/errors.js";
import type { SessionInfo } from "../../../contract/session-inspection.js";
import type { SessionTopology } from "../../../contract/session-topology.js";
import { isRecord, unwrapV1ResponseData } from "../host-response.js";
import {
  createV1SessionInspector,
  toV1SessionInfo,
  type V1SessionInspectionContext,
} from "./session-inspection.js";

export type V1SessionTopologyContext = V1SessionInspectionContext & {
  readonly client?: {
    readonly session?: {
      children?(options: { readonly path: { readonly id: string } }): Promise<unknown>;
    };
  };
};

function sessionChildren(context: V1SessionTopologyContext) {
  const session = context.client?.session;
  if (!isRecord(session)) {
    throw new InvalidHostContextError(
      "OpenCode v1 Session topology requires PluginInput.client.session",
    );
  }
  const children = Reflect.get(session, "children");
  if (typeof children !== "function") {
    throw new InvalidHostContextError(
      "OpenCode v1 SDK client does not expose session.children",
    );
  }
  return (options: { readonly path: { readonly id: string } }) =>
    Reflect.apply(children, session, [options]) as Promise<unknown>;
}

function normalizeChildren(value: unknown, parentID: string): readonly SessionInfo[] {
  if (!Array.isArray(value)) {
    throw new TypeError("OpenCode v1 Session children response is not an array");
  }

  return Object.freeze(
    value.map((item) => {
      const child = toV1SessionInfo(item);
      if (child.parentID !== parentID) {
        throw new TypeError(
          "OpenCode v1 Session children response has unexpected parentID",
        );
      }
      return child;
    }),
  );
}

/** Build a generation-independent direct Session topology reader for v1. */
export function createV1SessionTopology(
  context: V1SessionTopologyContext,
): SessionTopology {
  const inspector = createV1SessionInspector(context);
  const children = sessionChildren(context);

  return Object.freeze({
    get: inspector.get,
    async children(sessionID: string): Promise<readonly SessionInfo[]> {
      if (typeof sessionID !== "string" || sessionID.trim() === "") {
        throw new TypeError("Session id must be a non-empty string");
      }
      return normalizeChildren(
        unwrapV1ResponseData(
          await children({ path: { id: sessionID } }),
          "OpenCode v1 Session children lookup failed",
        ),
        sessionID,
      );
    },
  });
}
