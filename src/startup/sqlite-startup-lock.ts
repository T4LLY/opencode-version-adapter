import { open, lstat, realpath, unlink } from "node:fs/promises";
import { dirname, isAbsolute } from "node:path";

import { StartupPreflightError } from "./preflight.js";

const format = "opencode-startup-gate";
const version = 1;

async function validatedPath(databasePath: string, needsFile: boolean): Promise<string> {
  if (typeof databasePath !== "string" || !isAbsolute(databasePath)) {
    throw new StartupPreflightError("Startup gate database path must be absolute");
  }
  const directory = dirname(databasePath);
  const dirStat = await lstat(directory);
  if (!dirStat.isDirectory() || dirStat.isSymbolicLink()) {
    throw new StartupPreflightError("Startup gate directory must be a trusted real directory");
  }
  if (needsFile) {
    const fileStat = await lstat(databasePath);
    if (!fileStat.isFile() || fileStat.isSymbolicLink()) {
      throw new StartupPreflightError("Startup gate must be an existing regular SQLite file");
    }
    if (await realpath(databasePath) !== databasePath) {
      throw new StartupPreflightError("Startup gate path must be canonical");
    }
  }
  return databasePath;
}

/** Create a gate once. Startup NEVER implicitly creates, replaces or repairs one. */
export async function initializeSqliteStartupGate(databasePath: string): Promise<void> {
  const path = await validatedPath(databasePath, false);
  const file = await open(path, "wx", 0o600);
  await file.close();
  let initialized = false;
  try {
    const { DatabaseSync } = await import("node:sqlite");
    const db = new DatabaseSync(path);
    try {
      db.exec(`PRAGMA journal_mode=DELETE;
        CREATE TABLE startup_gate_identity (format TEXT PRIMARY KEY NOT NULL, version INTEGER NOT NULL);
        INSERT INTO startup_gate_identity (format, version) VALUES ('${format}', ${version});
        PRAGMA user_version=${version};`);
      initialized = true;
    } finally {
      db.close();
    }
  } finally {
    if (!initialized) await unlink(path).catch(() => {});
  }
}

/**
 * SQLite's OS-backed writer lock is held for the entire asynchronous callback.
 * Competing cooperating launchers fail immediately; a killed process releases
 * its SQLite lock without relying on stale PID files. Local filesystems only.
 * This is NOT proof that an independently launched OpenCode Host is stopped.
 */
export function createSqliteStartupGate(databasePath: string): <T>(run: () => Promise<T>) => Promise<T> {
  return async <T>(run: () => Promise<T>): Promise<T> => {
    const path = await validatedPath(databasePath, true);
    const { DatabaseSync } = await import("node:sqlite");
    const db = new DatabaseSync(path);
    let acquired = false;
    try {
      db.exec("PRAGMA busy_timeout=0");
      const schema = db.prepare("PRAGMA user_version").get() as {user_version?: number} | undefined;
      const row = db.prepare("SELECT format, version FROM startup_gate_identity").get() as {format?: unknown;version?: unknown} | undefined;
      if (schema?.user_version !== version || row?.format !== format || row.version !== version) {
        throw new StartupPreflightError("Unsupported or corrupt startup gate database");
      }
      try {
        db.exec("BEGIN IMMEDIATE");
        acquired = true;
      } catch (cause) {
        throw new StartupPreflightError("A competing startup already owns the startup gate", {cause});
      }
      return await run();
    } finally {
      try {
        if (acquired) db.exec("ROLLBACK");
      } finally {
        db.close();
      }
    }
  };
}
