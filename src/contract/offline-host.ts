/** Whether a stopped Host has root Sessions that would auto-resume. */
export type InterruptedSessions = "none" | "present" | "unknown";

/** One entry of a stopped Host's saved Worktree inventory. */
export interface PersistedHostWorktree {
  readonly directory: string;
  /** Recorded owner strategy; "" is the Host's default strategy. */
  readonly strategy: string;
}

/**
 * A stopped Host's persisted state could not be read or is not understood by
 * this adapter. Callers must treat it as unknown, never as empty.
 */
export class OfflineHostInspectionError extends Error {
  readonly code = "OFFLINE_HOST_INSPECTION_FAILED" as const;
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "OfflineHostInspectionError";
  }
}
