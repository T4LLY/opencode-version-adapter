import assert from "node:assert/strict";
import type { DatabaseSync } from "node:sqlite";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createOpenCodeV2OfflineReaders } from "../../src/startup/opencode-v2-offline.js";
import { runStartupPreflight } from "../../src/startup/preflight.js";

const [nodeMajor, nodeMinor] = process.versions.node.split(".").map(Number);
const sqliteAvailable = nodeMajor > 22 || (nodeMajor === 22 && nodeMinor >= 5);
const sqliteTest = (name: string, fn: () => Promise<void>) => test(name, { skip: !sqliteAvailable }, fn);
const project = "project-1";
const source = process.platform === "win32" ? "C:\\project\\source" : "/project/source";
const child = process.platform === "win32" ? "C:\\workspaces\\child" : "/workspaces/child";
const other = process.platform === "win32" ? "C:\\workspaces\\other" : "/workspaces/other";

async function withDb(fn: (db: DatabaseSync, filename: string) => Promise<void>) {
  const root = await mkdtemp(join(tmpdir(), "ova-v2-host-saved-"));
  const filename = join(root, "opencode.db");
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(filename);
  try {
    db.exec(`CREATE TABLE project (id TEXT PRIMARY KEY, worktree TEXT NOT NULL);
      CREATE TABLE session_v2 (id TEXT PRIMARY KEY, parent_id TEXT, time_suspended INTEGER);
      CREATE TABLE worktree (project_id TEXT NOT NULL, directory TEXT NOT NULL, strategy TEXT);`);
    db.prepare("INSERT INTO project VALUES (?,?)").run(project, source);
    db.prepare("INSERT INTO worktree VALUES (?,?,?)").run(project, child, "demand-native");
    await fn(db, filename);
  } finally {
    db.close();
    await rm(root, { recursive: true, force: true });
  }
}

function readers(filename: string) {
  return createOpenCodeV2OfflineReaders({ databasePath: filename, projectId: project, sourceDirectory: source });
}

sqliteTest("V2 reader verifies the saved Worktree owner, project identity, and global Session status", async () => withDb(async (db, filename) => {
  const reader = readers(filename);
  assert.equal(await reader.inspectInterruptedSessions(), "none");
  assert.deepEqual(await reader.readPersistedHostWorktrees(), [{ directory: child, strategy: "demand-native" }]);
  // The Host resumes every suspended root Session, including other projects.
  db.prepare("INSERT INTO session_v2 VALUES (?,?,?)").run("elsewhere", null, 1770000000000);
  assert.equal(await reader.inspectInterruptedSessions(), "present");
  db.prepare("UPDATE session_v2 SET parent_id = ? WHERE id = ?").run("parent", "elsewhere");
  assert.equal(await reader.inspectInterruptedSessions(), "none");
  db.prepare("INSERT INTO worktree VALUES (?,?,?)").run("another-project", other, "demand-native");
  assert.deepEqual(await reader.readPersistedHostWorktrees(), [{ directory: child, strategy: "demand-native" }]);
  assert.throws(() => createOpenCodeV2OfflineReaders({ databasePath: "relative.db", projectId: project, sourceDirectory: source }));
  const wrong = createOpenCodeV2OfflineReaders({ databasePath: filename, projectId: project, sourceDirectory: other });
  await assert.rejects(wrong.readPersistedHostWorktrees(), /identity\/source/);
}));

sqliteTest("V2 reader fails closed on absent, incomplete, or divergent Host schemas", async () => withDb(async (db, filename) => {
  const reader = readers(filename);
  db.exec("DROP TABLE session_v2");
  assert.equal(await reader.inspectInterruptedSessions(), "unknown");
  db.exec("CREATE TABLE project_directory (project_id TEXT, directory TEXT, strategy TEXT)");
  db.prepare("INSERT INTO project_directory VALUES (?,?,?)").run(project, other, "demand-native");
  await assert.rejects(reader.readPersistedHostWorktrees(), /Conflicting/);
  db.exec("DELETE FROM project_directory");
  db.prepare("INSERT INTO project_directory VALUES (?,?,?)").run(project, child, "demand-native");
  assert.equal((await reader.readPersistedHostWorktrees()).length, 1);
  db.exec("DROP TABLE worktree");
  assert.deepEqual(await reader.readPersistedHostWorktrees(), [{directory:child,strategy:"demand-native"}]);
  db.exec("DROP TABLE project_directory");
  await assert.rejects(reader.readPersistedHostWorktrees(), /Unsupported.*inventory/);
}));

sqliteTest("Missing database never becomes an empty inventory or no interrupted Sessions", async () => {
  const reader = readers(join(tmpdir(), "missing-ova-db-does-not-exist.db"));
  await assert.rejects(reader.readPersistedHostWorktrees(), /read-only/);
  await assert.rejects(reader.inspectInterruptedSessions(), /read-only/);
});

sqliteTest("Preflight integrates the actual read-only Host evidence before launch", async () => withDb(async (db, filename) => {
  let launched = false;
  const reader = readers(filename);
  const options = {
    mode: "strict" as const, sourceDirectory:source, strategyId:"demand-native", backendId:"demand",
    withExclusiveStartup: async <T>(run:()=>Promise<T>) => run(),
    inspectOfflineHost: async () => ({ process:"stopped" as const, exclusive:true, interruptedSessions:await reader.inspectInterruptedSessions() }),
    restore: async () => [{id:"child", sourceDirectory:source,directory:child,hasCheckpoint:true}],
    readPersistedHostWorktrees: () => reader.readPersistedHostWorktrees(),
    readPersistedIsolations: async () => [{directory:child,backendId:"demand",lifecycle:"ACTIVE",visibility:"staged"}],
    launch: async () => {launched = true;return 0;},
  };
  const result = await runStartupPreflight(options);
  assert.equal(result.status,"launched");
  assert.equal(launched,true);
  launched = false;
  db.prepare("INSERT INTO session_v2 VALUES (?,?,?)").run("suspended", null, 1770000000000);
  await assert.rejects(runStartupPreflight(options), /Interrupted Sessions/);
  assert.equal(launched,false);
}));
