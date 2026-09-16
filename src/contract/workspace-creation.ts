import type { WorkspaceInfo } from "./workspace-registration.js";

/**
 * Generation-independent request for creating one canonical OpenCode Workspace.
 *
 * This operation creates the host control-plane Workspace record and drives the
 * registered Workspace adapter lifecycle. It does not create or copy consumer
 * backend contents by itself.
 */
export interface WorkspaceCreateRequest {
  readonly type: string;
  readonly branch?: string | null;
  readonly extra?: unknown;
}

/**
 * Shared failure raised when host Workspace creation fails and the adapter cannot
 * prove that the canonical host record was removed again.
 */
export class WorkspaceCreationRollbackError extends AggregateError {
  readonly workspaceId: string;

  constructor(workspaceId: string, createError: unknown, rollbackError: unknown) {
    super(
      [createError, rollbackError],
      `Canonical Workspace '${workspaceId}' creation failed and host rollback also failed`,
      { cause: createError },
    );
    this.name = "WorkspaceCreationRollbackError";
    this.workspaceId = workspaceId;
  }
}

/** Host-owned control-plane operations used by workspace-orchestrating consumers. */
export interface WorkspaceCreator {
  create(input: WorkspaceCreateRequest): Promise<WorkspaceInfo>;
  remove(workspaceId: string): Promise<void>;
}
