/** Project-scoped Worktree operations owned by the OpenCode host, not the strategy. */
export interface WorktreeHostCreateRequest {
  readonly projectId: string;
  readonly name?: string;
  readonly from?: string;
  readonly directory?: string;
  readonly branch?: string;
}

export interface WorktreeHostRemoveRequest {
  readonly projectId: string;
  readonly directory: string;
  readonly force: boolean;
}

/** One host inventory entry. Its strategy is the recorded host owner. */
export interface WorktreeHostEntry {
  readonly directory: string;
  readonly strategy: string;
}

/** Host operation results do not imply Demand ownership or a completed WASIX adoption. */
export interface WorktreeHostOperations {
  create(input: WorktreeHostCreateRequest): Promise<{ readonly directory: string }>;
  list(projectId: string): Promise<readonly WorktreeHostEntry[]>;
  refresh(projectId: string): Promise<void>;
  remove(input: WorktreeHostRemoveRequest): Promise<void>;
}
