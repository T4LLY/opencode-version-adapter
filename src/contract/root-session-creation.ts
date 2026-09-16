/** Generation-independent request for starting one root host Session in a canonical Workspace. */
export interface RootSessionCreateRequest {
  readonly workspaceId: string;
}

/** Minimum identity returned for a newly-created root Session. */
export interface RootSessionInfo {
  readonly id: string;
  readonly workspaceId: string;
}

/** Host-owned control-plane operation for starting a root Session in an existing Workspace. */
export interface RootSessionCreator {
  create(input: RootSessionCreateRequest): Promise<RootSessionInfo>;
}
