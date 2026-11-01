import { CAPABILITIES } from "../../../contract/capabilities.js";
import { InvalidHostContextError } from "../../../contract/errors.js";
import type {
  WorktreeHostEntry,
  WorktreeHostOperations,
} from "../../../contract/worktree-operations.js";
import { isRecord, requiredString } from "../host-data.js";
import type { V2CapabilityAdapter } from "../adapter.js";

/** Narrow OpenCode v2 server host API; not a worktree strategy implementation. */
export interface V2WorktreeOperationsContext {
  readonly worktree?: {
    create?(input: {
      readonly projectID: string;
      readonly name?: string;
      readonly from?: string;
      readonly directory?: string;
      readonly branch?: string;
    }): Promise<unknown>;
    list?(input: { readonly projectID: string }): Promise<unknown>;
    refresh?(input: { readonly projectID: string }): Promise<unknown>;
    remove?(input: {
      readonly projectID: string;
      readonly directory: string;
      readonly force: boolean;
    }): Promise<unknown>;
  };
}

function optionalString(value: string | undefined, name: string): string | undefined {
  return value === undefined ? undefined : requiredString(value, `${name} must be a non-empty string`);
}

function toInventory(value: unknown): readonly WorktreeHostEntry[] {
  if (!Array.isArray(value)) {
    throw new TypeError("OpenCode v2 Worktree inventory is not an array");
  }
  return value.map((entry: unknown): WorktreeHostEntry => {
    if (!isRecord(entry)) {
      throw new TypeError("OpenCode v2 Worktree inventory contains an invalid entry");
    }
    // The Host reports Worktrees of its default strategy without a strategy
    // id (null or absent). Normalize them to "" like the offline readers do,
    // so consumers can filter for their own owner instead of failing.
    const strategy = entry.strategy === null || entry.strategy === undefined
      ? ""
      : requiredString(entry.strategy, "Worktree inventory entry has invalid strategy");
    return Object.freeze({
      directory: requiredString(entry.directory, "Worktree inventory entry has invalid directory"),
      strategy,
    });
  });
}

/** Fail closed before exposing any controller if one of the four host operations is missing. */
export function createV2WorktreeHostOperations(
  context: V2WorktreeOperationsContext,
): WorktreeHostOperations {
  const host = context.worktree;
  if (!host || typeof host.create !== "function" || typeof host.list !== "function"
    || typeof host.refresh !== "function" || typeof host.remove !== "function") {
    throw new InvalidHostContextError(
      "OpenCode v2 Worktree host operations require context.worktree.create/list/refresh/remove",
    );
  }
  const create = host.create.bind(host);
  const list = host.list.bind(host);
  const refresh = host.refresh.bind(host);
  const remove = host.remove.bind(host);
  return Object.freeze<WorktreeHostOperations>({
    async create(input) {
      const projectID = requiredString(input.projectId, "Worktree project ID must be non-empty");
      const result = await create({
        projectID,
        ...(optionalString(input.name, "Worktree name") === undefined ? {} : { name: input.name }),
        ...(optionalString(input.from, "Worktree source") === undefined ? {} : { from: input.from }),
        ...(optionalString(input.directory, "Worktree directory") === undefined ? {} : { directory: input.directory }),
        ...(optionalString(input.branch, "Worktree branch") === undefined ? {} : { branch: input.branch }),
      });
      if (!isRecord(result)) {
        throw new TypeError("OpenCode v2 Worktree create response is not an object");
      }
      return Object.freeze({ directory: requiredString(result.directory, "Worktree create response has invalid directory") });
    },
    async list(projectId) {
      return toInventory(await list({ projectID: requiredString(projectId, "Worktree project ID must be non-empty") }));
    },
    async refresh(projectId) {
      await refresh({ projectID: requiredString(projectId, "Worktree project ID must be non-empty") });
    },
    async remove(input) {
      if (typeof input.force !== "boolean") {
        throw new TypeError("Worktree remove force must be a boolean");
      }
      await remove({
        projectID: requiredString(input.projectId, "Worktree project ID must be non-empty"),
        directory: requiredString(input.directory, "Worktree remove directory must be non-empty"),
        force: input.force,
      });
    },
  });
}

/** V2 generation mapping validates the complete host control surface before activation. */
export function createV2WorktreeHostOperationsCapability(): V2CapabilityAdapter<V2WorktreeOperationsContext> {
  return {
    capability: CAPABILITIES.worktreeOperations,
    install(context) {
      createV2WorktreeHostOperations(context);
    },
  };
}
