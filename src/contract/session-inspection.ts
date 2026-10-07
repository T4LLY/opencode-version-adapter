import type { MaybePromise } from "./lifecycle.js";

/** Generation-independent Session metadata required by host integrations. */
export interface SessionInfo {
  readonly id: string;
  readonly parentID?: string;
  readonly directory?: string;
  readonly workspaceId?: string;
}

/** A host-confirmed absent Session; transport and other lookup errors remain unchanged. */
export class SessionNotFoundError extends Error {
  readonly sessionID: string;

  constructor(sessionID: string, options?: ErrorOptions) {
    super(`Session not found: ${sessionID}`, options);
    this.name = "SessionNotFoundError";
    this.sessionID = sessionID;
  }
}

/** Read-only host Session lookup. It does not own Session lifecycle. */
export interface SessionInspector {
  get(sessionID: string): MaybePromise<SessionInfo>;
}
