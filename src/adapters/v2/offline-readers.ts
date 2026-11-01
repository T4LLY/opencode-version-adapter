import { isAbsolute } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import {
  OfflineHostInspectionError,
  type InterruptedSessions,
  type PersistedHostWorktree,
} from "../../contract/offline-host.js";

/**
 * Read-only, version-checked evidence from a STOPPED OpenCode V2 Host.
 * These readers only normalize OpenCode's own persisted schema across V2
 * releases. They never start the Host, alter its database or acquire a lock,
 * and they make no admission decision; startup policy belongs to the caller.
 */
export interface OpenCodeV2OfflineDatabaseOptions {
  readonly databasePath: string;
  readonly projectId: string;
  /** Canonical source directory stored in the OpenCode project table. */
  readonly sourceDirectory: string;
}

export interface OpenCodeV2OfflineReaders {
  /** Global inspection: OpenCode service mode may resume Sessions from ANY project. */
  inspectInterruptedSessions(): Promise<InterruptedSessions>;
  /** Saved inventory, not discovered filesystem contents or running Host APIs. */
  readPersistedHostWorktrees(): Promise<readonly PersistedHostWorktree[]>;
}

function requireString(value: string, name: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new OfflineHostInspectionError(`${name} is required`);
  }
  return value;
}

function requireAbsolute(value: string, name: string): string {
  const result = requireString(value, name);
  if (!isAbsolute(result)) throw new OfflineHostInspectionError(`${name} must be absolute`);
  return result;
}

function hasColumns(db: DatabaseSync, table: string, required: readonly string[]): boolean {
  // Table identifiers are constants defined below, never caller-controlled SQL.
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  return required.every((name) => columns.some((column) => column.name === name));
}

async function openReadOnly(path: string): Promise<DatabaseSync> {
  try {
    // Node 20 must still be able to import OVA for its non-startup features.
    // node:sqlite is loaded only when this explicitly V2/Node 22+ reader is used.
    const { DatabaseSync } = await import("node:sqlite");
    return new DatabaseSync(path, { readOnly: true });
  } catch (cause) {
    throw new OfflineHostInspectionError("OpenCode V2 database cannot be opened read-only", { cause });
  }
}

function getSavedRecords(db: DatabaseSync, table: "worktree" | "project_directory", projectId: string): PersistedHostWorktree[] {
  const rows = db.prepare(`SELECT directory, strategy FROM ${table} WHERE project_id = ?`).all(projectId) as
    { directory: unknown; strategy: unknown }[];
  return rows.map((row) => {
    if (typeof row.directory !== "string" || !isAbsolute(row.directory) ||
        (row.strategy !== null && typeof row.strategy !== "string")) {
      throw new OfflineHostInspectionError(`Malformed ${table} record in OpenCode database`);
    }
    // A null strategy is the Host's default/non-Demand strategy. Retain it
    // so callers can ignore other registered owners.
    return { directory: row.directory, strategy: row.strategy ?? "" } as PersistedHostWorktree;
  });
}

function sameRecords(a: readonly PersistedHostWorktree[], b: readonly PersistedHostWorktree[]): boolean {
  if (a.length !== b.length) return false;
  const key = (item: PersistedHostWorktree) => JSON.stringify([item.directory, item.strategy]);
  const aa = a.map(key).sort();
  const bb = b.map(key).sort();
  return aa.every((value, index) => value === bb[index]);
}

export function createOpenCodeV2OfflineReaders(options: OpenCodeV2OfflineDatabaseOptions): OpenCodeV2OfflineReaders {
  const databasePath = requireAbsolute(options?.databasePath, "databasePath");
  const projectId = requireString(options.projectId, "projectId");
  const sourceDirectory = requireAbsolute(options.sourceDirectory, "sourceDirectory");
  return Object.freeze({
    async inspectInterruptedSessions(): Promise<InterruptedSessions> {
      const db = await openReadOnly(databasePath);
      try {
        // Absence/renaming of a column MUST NOT be interpreted as zero
        // suspended Sessions after a Host version change.
        if (!hasColumns(db, "session_v2", ["parent_id", "time_suspended"])) return "unknown";
        const record = db.prepare(`SELECT 1 AS pending FROM session_v2
          WHERE parent_id IS NULL AND time_suspended IS NOT NULL LIMIT 1`).get();
        return record === undefined ? "none" : "present";
      } catch (cause) {
        throw new OfflineHostInspectionError("OpenCode V2 interrupted Session inspection failed", { cause });
      } finally {
        db.close();
      }
    },
    async readPersistedHostWorktrees(): Promise<readonly PersistedHostWorktree[]> {
      const db = await openReadOnly(databasePath);
      try {
        if (!hasColumns(db, "project", ["id", "worktree"])) {
          throw new OfflineHostInspectionError("Unsupported OpenCode V2 project schema");
        }
        const project = db.prepare("SELECT worktree FROM project WHERE id = ?").get(projectId) as
          { worktree: unknown } | undefined;
        if (project === undefined || project.worktree !== sourceDirectory) {
          throw new OfflineHostInspectionError("OpenCode project identity/source directory mismatch");
        }
        const modern = hasColumns(db, "worktree", ["project_id", "directory", "strategy"]);
        const legacy = hasColumns(db, "project_directory", ["project_id", "directory", "strategy"]);
        if (!modern && !legacy) {
          throw new OfflineHostInspectionError("Unsupported OpenCode V2 persisted Worktree inventory schema");
        }
        const modernRows = modern ? getSavedRecords(db, "worktree", projectId) : undefined;
        const legacyRows = legacy ? getSavedRecords(db, "project_directory", projectId) : undefined;
        if (modernRows && legacyRows && !sameRecords(modernRows, legacyRows)) {
          throw new OfflineHostInspectionError("Conflicting OpenCode V2 persisted Worktree inventories");
        }
        return Object.freeze(modernRows ?? legacyRows ?? []);
      } catch (cause) {
        if (cause instanceof OfflineHostInspectionError) throw cause;
        throw new OfflineHostInspectionError("OpenCode V2 persisted Worktree inspection failed", { cause });
      } finally {
        db.close();
      }
    },
  });
}
