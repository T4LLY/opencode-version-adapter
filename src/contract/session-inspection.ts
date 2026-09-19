import type { MaybePromise } from "./lifecycle.js";

/** Generation-independent Session metadata required by host integrations. */
export interface SessionInfo {
  readonly id: string;
  readonly parentID?: string;
  readonly directory?: string;
  readonly workspaceId?: string;
}

/** Read-only host Session lookup. It does not own Session lifecycle. */
export interface SessionInspector {
  get(sessionID: string): MaybePromise<SessionInfo>;
}
