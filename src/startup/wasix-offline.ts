import { lstat, readFile } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { StartupPreflightError, type PersistedIsolation } from "./preflight.js";

/** Versioned stopped-Host authority written by WASIX durable-metadata.ts. */
export function createWasixOfflineMetadataReader(options: { readonly metadataPath: string; readonly nativeBackendId?: string }): {
  readPersistedIsolations(): Promise<readonly PersistedIsolation[]>;
} {
  const path = options?.metadataPath;
  if (typeof path !== "string" || !isAbsolute(path)) {
    throw new StartupPreflightError("WASIX metadataPath must be absolute");
  }
  return Object.freeze({
    async readPersistedIsolations(): Promise<readonly PersistedIsolation[]> {
      try {
        const stat = await lstat(path);
        if (!stat.isFile() || stat.size > 4 * 1024 * 1024) {
          throw new Error("Unsafe WASIX metadata file");
        }
        const doc: unknown = JSON.parse(await readFile(path, "utf8"));
        if (!doc || typeof doc !== "object") throw new Error("Invalid WASIX metadata document");
        const value = doc as Record<string, unknown>;
        if (value.format !== "wasix-isolate-metadata" || value.version !== 1 || !Array.isArray(value.isolates)) {
          throw new Error("Unknown WASIX metadata schema");
        }
        const seen = new Set<string>();
        const directories = new Set<string>();
        const result: PersistedIsolation[] = [];
        for (const item of value.isolates as unknown[]) {
          if (!item || typeof item !== "object") throw new Error("Invalid WASIX record");
          const entry = item as Record<string, unknown>;
          if (typeof entry.workspaceDirectory !== "string" || !isAbsolute(entry.workspaceDirectory) ||
              typeof entry.sourceReference !== "string" || !entry.sourceReference ||
              typeof entry.workspaceReference !== "string" || !entry.workspaceReference ||
              typeof entry.backendId !== "string" || !entry.backendId ||
              typeof entry.network !== "boolean" ||
              typeof entry.createdAt !== "string" || !entry.createdAt ||
              typeof entry.updatedAt !== "string" || !entry.updatedAt ||
              !["CREATING", "ACTIVE", "CLOSING", "CLOSED", "BROKEN"].includes(entry.lifecycle as string) ||
              !["live", "staged"].includes(entry.workspaceVisibility as string) ||
              seen.has(entry.workspaceReference) || directories.has(entry.workspaceDirectory)) {
            throw new Error("Malformed or duplicated WASIX record");
          }
          // Native Worktree ownership is directory-keyed in WASIX. Other
          // reference formats cannot prove pre-Host reconciliation readiness.
          if (entry.backendId === options.nativeBackendId && entry.workspaceReference !== entry.workspaceDirectory) {
            throw new Error("Non-canonical WASIX Worktree reference");
          }
          seen.add(entry.workspaceReference);
          directories.add(entry.workspaceDirectory);
          result.push({ directory: entry.workspaceDirectory, backendId: entry.backendId,
            lifecycle: entry.lifecycle as string, visibility: entry.workspaceVisibility as string });
        }
        return Object.freeze(result);
      } catch (cause) {
        throw new StartupPreflightError("WASIX persisted isolation metadata unavailable or invalid", { cause });
      }
    },
  });
}
