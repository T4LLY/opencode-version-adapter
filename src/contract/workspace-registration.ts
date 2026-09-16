import type { MaybePromise } from "./lifecycle.js";

/**
 * Generation-independent Workspace metadata required by the approved
 * demand-runtime consumer. Fields owned by OpenCode remain opaque to the
 * version adapter beyond preserving this stable shape.
 */
export interface WorkspaceInfo {
  readonly id: string;
  readonly type: string;
  readonly name: string;
  readonly branch: string | null;
  readonly directory: string | null;
  readonly extra: unknown | null;
  readonly projectID: string;
}

/** The only target form required by the approved demand-runtime consumer. */
export interface LocalWorkspaceTarget {
  readonly type: "local";
  readonly directory: string;
}

/**
 * Generation-independent source context available when a Workspace is created.
 *
 * `hostDirectory` and `hostWorktree` describe the OpenCode host activation that
 * owns the registration. `sourceWorkspace` is present only when the selected
 * generation explicitly supplies a source Workspace; adapters must not
 * fabricate one when the host omits it.
 */
export interface WorkspaceCreationContext {
  readonly hostDirectory: string;
  readonly hostWorktree: string;
  readonly sourceWorkspace?: WorkspaceInfo;
}

/**
 * Consumer-owned Workspace lifecycle.
 *
 * OpenCode-generation-specific values that no approved consumer needs (for
 * example v1 create-time environment variables) stay out of the shared
 * contract and are absorbed by the generation adapter.
 */
export interface WorkspaceAdapter {
  readonly name: string;
  readonly description: string;
  configure(info: WorkspaceInfo): MaybePromise<WorkspaceInfo>;
  create(info: WorkspaceInfo, context: WorkspaceCreationContext): MaybePromise<void>;
  remove(info: WorkspaceInfo): MaybePromise<void>;
  target(info: WorkspaceInfo): MaybePromise<LocalWorkspaceTarget>;
}

/** One exact consumer-owned Workspace type registration. */
export interface WorkspaceRegistration {
  readonly type: string;
  readonly adapter: WorkspaceAdapter;
}
