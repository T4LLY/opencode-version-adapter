import type { MaybePromise } from "./lifecycle.js";
import type { SessionInfo, SessionInspector } from "./session-inspection.js";

/** Read-only direct Session topology exposed by the host. */
export interface SessionTopology extends SessionInspector {
  children(sessionID: string): MaybePromise<readonly SessionInfo[]>;
}
