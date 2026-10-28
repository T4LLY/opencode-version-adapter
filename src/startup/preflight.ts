/**
 * Pre-host admission. No native OpenCode API is called here: all reads MUST
 * operate with the Host stopped, using trusted offline authorities.
 * In particular, Host worktree.list() after startup is NOT a preflight proof.
 */
export type StartupMode = "strict" | "allow-resume" | "restore-only";
export type InterruptedSessions = "none" | "present" | "unknown";

export interface OfflineHostState {
  /** Unknown and running are both unsafe for pre-host recovery. */
  readonly process: "stopped" | "running" | "unknown";
  /** The caller has excluded OTHER cooperating launchers until launch returns. */
  readonly exclusive: boolean;
  readonly interruptedSessions: InterruptedSessions;
}

export interface RestoredWorkspaceIdentity {
  readonly id: string;
  readonly sourceDirectory: string;
  readonly directory: string;
  readonly hasCheckpoint: boolean;
}

export interface PersistedHostWorktree {
  readonly directory: string;
  readonly strategy: string;
}

export interface PersistedIsolation {
  readonly directory: string;
  readonly backendId: string;
  readonly lifecycle: string;
  readonly visibility: string;
}

/**
 * This is a trusted COMPOSITION contract, not a plugin setup hook.
 * The three offline readers must NOT start OpenCode or query its running API.
 */
export interface StartupPreflightInput<T> {
  readonly mode: StartupMode;
  readonly sourceDirectory: string;
  readonly strategyId: string;
  readonly backendId: string;
  /** Cross-process lock held throughout inspection, restoration and launch. */
  readonly withExclusiveStartup: <R>(run: () => Promise<R>) => Promise<R>;
  /** Detect running Host and interrupted Sessions BEFORE restore or launch. */
  readonly inspectOfflineHost: () => Promise<OfflineHostState>;
  /** Demand strategy.prepare(): must actually restore and verify physical Writers. */
  readonly restore: () => Promise<readonly RestoredWorkspaceIdentity[]>;
  /** Read the SAVED OpenCode Worktree inventory without starting OpenCode. */
  readonly readPersistedHostWorktrees: () => Promise<readonly PersistedHostWorktree[]>;
  /** Read WASIX metadata without starting OpenCode. */
  readonly readPersistedIsolations: () => Promise<readonly PersistedIsolation[]>;
  /** Called only after the complete pre-start admission check succeeds. */
  readonly launch?: (restored: readonly RestoredWorkspaceIdentity[]) => Promise<T>;
}

export type StartupPreflightResult<T> =
  | { readonly status: "restored-only"; readonly restored: readonly RestoredWorkspaceIdentity[] }
  | { readonly status: "launched"; readonly restored: readonly RestoredWorkspaceIdentity[]; readonly result: T };

export class StartupPreflightError extends Error {
  readonly code = "STARTUP_PREFLIGHT_BLOCKED" as const;
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "StartupPreflightError";
  }
}

function requireNonempty(value: string, field: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new StartupPreflightError(`${field} is required`);
  }
  return value;
}

function requireDirectory(value: string, field: string): string {
  const path = requireNonempty(value, field);
  // Absolute Windows drive, UNC, or POSIX path. Never accept a relative path.
  if (!/^(?:[a-zA-Z]:[\\/]|\\\\[^\\/]+[\\/][^\\/]+|\/)/.test(path)) {
    throw new StartupPreflightError(`${field} must be absolute`);
  }
  return path;
}

function validateRestored(
  entries: readonly RestoredWorkspaceIdentity[], source: string,
): ReadonlyMap<string, RestoredWorkspaceIdentity> {
  if (!Array.isArray(entries)) throw new StartupPreflightError("Demand restoration returned no inventory");
  const directories = new Map<string, RestoredWorkspaceIdentity>();
  const ids = new Set<string>();
  for (const entry of entries) {
    if (!entry || entry.hasCheckpoint !== true || entry.sourceDirectory !== source) {
      throw new StartupPreflightError("Demand workspace has no committed checkpoint or belongs to another source");
    }
    const id = requireNonempty(entry.id, "Demand workspace ID");
    const directory = requireDirectory(entry.directory, "Demand workspace directory");
    if (ids.has(id) || directories.has(directory)) {
      throw new StartupPreflightError("Duplicate Demand identity or directory");
    }
    ids.add(id);
    directories.set(directory, entry);
  }
  return directories;
}

/**
 * Inspect exact saved Worktree/Isolate inventories before Host launch.
 * Do not silently auto-adopt, refresh, or delete missing entries.
 */
export function verifyOfflineWorktreeReadiness(input: {
  readonly sourceDirectory: string;
  readonly strategyId: string;
  readonly backendId: string;
  readonly restored: readonly RestoredWorkspaceIdentity[];
  readonly host: readonly PersistedHostWorktree[];
  readonly isolation: readonly PersistedIsolation[];
}): void {
  const source = requireDirectory(input.sourceDirectory, "sourceDirectory");
  const strategyId = requireNonempty(input.strategyId, "strategyId");
  const backendId = requireNonempty(input.backendId, "backendId");
  const restored = validateRestored(input.restored, source);
  if (!Array.isArray(input.host) || !Array.isArray(input.isolation)) {
    throw new StartupPreflightError("Offline Host or WASIX inventory is unavailable");
  }
  const host = new Set<string>();
  for (const entry of input.host) {
    if (!entry || typeof entry.strategy !== "string") {
      throw new StartupPreflightError("Malformed offline Host Worktree inventory");
    }
    if (entry.strategy !== strategyId) continue;
    const directory = requireDirectory(entry.directory, "Host Worktree directory");
    if (!restored.has(directory) || host.has(directory)) {
      throw new StartupPreflightError("Host Worktree inventory mismatches restored Demand workspaces");
    }
    host.add(directory);
  }
  if (host.size !== restored.size) {
    throw new StartupPreflightError("Host Worktree inventory is missing restored Demand workspaces");
  }
  const isolation = new Set<string>();
  for (const entry of input.isolation) {
    if (!entry || typeof entry.backendId !== "string") {
      throw new StartupPreflightError("Malformed offline WASIX inventory");
    }
    if (entry.backendId !== backendId) continue;
    const directory = requireDirectory(entry.directory, "WASIX workspace directory");
    if (!restored.has(directory) || isolation.has(directory) || entry.lifecycle !== "ACTIVE" || entry.visibility !== "staged") {
      throw new StartupPreflightError("WASIX metadata is inactive, duplicated, or mismatched");
    }
    isolation.add(directory);
  }
  if (isolation.size !== restored.size) {
    throw new StartupPreflightError("WASIX metadata is missing restored Demand workspaces");
  }
}

/**
 * The CLI spawns OpenCode in a DIFFERENT process. Demand's prepared physical
 * Writer/lease belongs to this one and cannot be transferred by copying the
 * readiness inventory. Do not start a child with restored persistent Worktrees
 * until an independently verified Writer handoff protocol actually exists.
 * Same-process integrations retain their own lifetime/admission responsibility.
 */
export function assertExternalHostWriterSafety(restored: readonly RestoredWorkspaceIdentity[]): void {
  if (!Array.isArray(restored)) throw new StartupPreflightError("Invalid restored Writer inventory");
  if (restored.length !== 0) {
    throw new StartupPreflightError(
      "External OpenCode launch cannot inherit Demand Writer leases from preflight; " +
      "restored Worktrees require same-process Host admission or a verified Writer handoff",
    );
  }
}

/** A failed/unknown check never reaches launch. All exceptions propagate. */
export async function runStartupPreflight<T>(
  input: StartupPreflightInput<T>,
): Promise<StartupPreflightResult<T>> {
  if (!input || (input.mode !== "strict" && input.mode !== "allow-resume" && input.mode !== "restore-only")) {
    throw new StartupPreflightError("Explicit startup mode is required");
  }
  requireDirectory(input.sourceDirectory, "sourceDirectory");
  requireNonempty(input.strategyId, "strategyId");
  requireNonempty(input.backendId, "backendId");
  if (typeof input.withExclusiveStartup !== "function" ||
      typeof input.inspectOfflineHost !== "function" ||
      typeof input.restore !== "function") {
    throw new StartupPreflightError("Trusted startup lock, offline inspection and Demand restoration are mandatory");
  }
  if (input.mode !== "restore-only" && (typeof input.launch !== "function" ||
      typeof input.readPersistedHostWorktrees !== "function" ||
      typeof input.readPersistedIsolations !== "function")) {
    throw new StartupPreflightError("Launch requires offline Host/WASIX authorities and launcher");
  }
  return input.withExclusiveStartup(async () => {
    const state = await input.inspectOfflineHost();
    if (!state || state.process !== "stopped" || state.exclusive !== true) {
      throw new StartupPreflightError("Host must be stopped and cooperative launchers excluded");
    }
    if (state.interruptedSessions !== "none" && state.interruptedSessions !== "present" && state.interruptedSessions !== "unknown") {
      throw new StartupPreflightError("Interrupted Session state was not verified");
    }
    // Restoration alone is safe while interrupted Session status remains unknown;
    // it MUST NOT start Host or claim Host Ready.
    if (input.mode !== "restore-only" &&
        (state.interruptedSessions === "unknown" ||
         (state.interruptedSessions === "present" && input.mode === "strict"))) {
      throw new StartupPreflightError("Interrupted Sessions are present or cannot be ruled out; Host launch refused");
    }
    const restored = Object.freeze([...await input.restore()]);
    validateRestored(restored, input.sourceDirectory);
    if (input.mode === "restore-only") return { status: "restored-only", restored };
    const host = await input.readPersistedHostWorktrees();
    const isolation = await input.readPersistedIsolations();
    verifyOfflineWorktreeReadiness({
      sourceDirectory: input.sourceDirectory, strategyId: input.strategyId,
      backendId: input.backendId, restored, host, isolation,
    });
    const result = await input.launch!(restored);
    return { status: "launched", restored, result };
  });
}
