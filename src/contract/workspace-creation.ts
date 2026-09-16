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

/** Host-owned control-plane operations used by workspace-orchestrating consumers. */
export interface WorkspaceCreator {
  create(input: WorkspaceCreateRequest): Promise<WorkspaceInfo>;
  remove(workspaceId: string): Promise<void>;
}
