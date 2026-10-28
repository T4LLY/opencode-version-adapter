import type { StartupPreflightInput, OfflineHostState, RestoredWorkspaceIdentity } from "./preflight.js";
import { StartupPreflightError } from "./preflight.js";
import { createOpenCodeV2OfflineReaders, type OpenCodeV2OfflineDatabaseOptions } from "./opencode-v2-offline.js";
import { createWasixOfflineMetadataReader } from "./wasix-offline.js";

/** Demand's real, already constructed persistent Worktree strategy. */
export interface DemandStartupPreparer {
  prepare(sourceDirectory: string): Promise<readonly RestoredWorkspaceIdentity[]>;
}

/**
 * Glue for explicit, trusted out-of-process startup compositions. The caller
 * retains Host-process detection, cross-process lock, and lifecycle ownership.
 * This does not create or migrate Demand databases or start an OpenCode Host.
 */
export function createOpenCodeV2DemandWasixStartupAuthorities<T>(options: {
  readonly database: OpenCodeV2OfflineDatabaseOptions;
  readonly wasixMetadataPath: string;
  readonly demand: DemandStartupPreparer;
  readonly strategyId: string;
  readonly backendId: string;
  readonly withExclusiveStartup: StartupPreflightInput<T>["withExclusiveStartup"];
  /** Must prove no OpenCode process can access the target database or Writer. */
  readonly inspectStoppedHost: () => Promise<"stopped" | "running" | "unknown">;
}): Omit<StartupPreflightInput<T>, "mode" | "launch"> {
  if (!options || typeof options.demand?.prepare !== "function" ||
      typeof options.withExclusiveStartup !== "function" ||
      typeof options.inspectStoppedHost !== "function") {
    throw new StartupPreflightError("Real startup authorities and exclusive coordinator are required");
  }
  const host = createOpenCodeV2OfflineReaders(options.database);
  const wasix = createWasixOfflineMetadataReader({ metadataPath: options.wasixMetadataPath, nativeBackendId: options.backendId });
  return Object.freeze({
    sourceDirectory: options.database.sourceDirectory,
    strategyId: options.strategyId,
    backendId: options.backendId,
    withExclusiveStartup: options.withExclusiveStartup,
    async inspectOfflineHost(): Promise<OfflineHostState> {
      const process = await options.inspectStoppedHost();
      if (process !== "stopped") return { process, exclusive: false, interruptedSessions: "unknown" };
      // This method is called under withExclusiveStartup. The composition owns
      // the cross-process lock; do not claim safety without that contract.
      return { process: "stopped", exclusive: true,
        interruptedSessions: await host.inspectInterruptedSessions() };
    },
    restore: () => options.demand.prepare(options.database.sourceDirectory),
    readPersistedHostWorktrees: () => host.readPersistedHostWorktrees(),
    readPersistedIsolations: () => wasix.readPersistedIsolations(),
  });
}
