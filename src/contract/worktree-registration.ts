import type { MaybePromise } from "./lifecycle.js";

/** Cancellation context supplied by the OpenCode host to Worktree operations. */
export interface WorktreeOperationContext {
  readonly signal: AbortSignal;
}

/** Consumer-owned input for creating one local Worktree. */
export interface WorktreeCreateInput {
  readonly sourceDirectory: string;
  readonly suggestedDirectory: string;
  readonly branch?: string;
}

export interface WorktreeCreateResult {
  readonly directory: string;
}

export interface WorktreeRemoveInput {
  readonly directory: string;
  readonly force: boolean;
}

export interface WorktreeListEntry {
  readonly directory: string;
  readonly type: "root" | "worktree";
}

/**
 * Generation-independent local Worktree strategy.
 *
 * The consumer owns backing-workspace policy. OpenCode owns naming, inventory,
 * registration lifetime, and cancellation delivery.
 */
export interface WorktreeStrategy {
  readonly id: string;
  create(
    input: WorktreeCreateInput,
    context: WorktreeOperationContext,
  ): MaybePromise<WorktreeCreateResult>;
  remove(
    input: WorktreeRemoveInput,
    context: WorktreeOperationContext,
  ): MaybePromise<void>;
  list(
    sourceDirectory: string,
    context: WorktreeOperationContext,
  ): MaybePromise<readonly WorktreeListEntry[]>;
}

/** One consumer-owned Worktree strategy registration. */
export interface WorktreeRegistration {
  readonly strategy: WorktreeStrategy;
}
