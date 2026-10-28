import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { createOpenCodeV2DemandWasixStartupAuthorities } from "../../src/startup/real-authorities.js";
import { createWasixOfflineMetadataReader } from "../../src/startup/wasix-offline.js";
import { runStartupPreflight } from "../../src/startup/preflight.js";

const supported = typeof DatabaseSync === "function";
const testSqlite = supported ? test : test.skip;

testSqlite("Real authorities compose OpenCode SQLite, persisted WASIX metadata and Demand prepare before launch", async () => {
  const dir = await mkdtemp(join(tmpdir(), "ova-real-authorities-"));
  const dbPath = join(dir, "host.db"), metadataPath = join(dir, "isolates.json");
  const source = join(dir, "source"), child = join(dir, "worktree");
  const format = (entries: unknown[]) => JSON.stringify({ format:"wasix-isolate-metadata", version:1, isolates:entries });
  const active = {
    sourceReference:source, workspaceReference:child, backendId:"demand", workspaceDirectory:child,
    workspaceVisibility:"staged", network:false, lifecycle:"ACTIVE",
    createdAt:"2026-10-28T00:00:00Z", updatedAt:"2026-10-28T00:00:00Z",
  };
  let db: DatabaseSync | undefined;
  try {
    db = new DatabaseSync(dbPath);
    db.exec(`CREATE TABLE project (id TEXT, worktree TEXT);
      CREATE TABLE worktree (project_id TEXT, directory TEXT, strategy TEXT);
      CREATE TABLE session_v2 (id TEXT, parent_id TEXT, time_suspended INTEGER);`);
    db.prepare("INSERT INTO project VALUES (?,?)").run("project",source);
    db.prepare("INSERT INTO worktree VALUES (?,?,?)").run("project",child,"demand-native");
    await writeFile(metadataPath, format([active]));
    const events: string[] = [];
    const create = () => createOpenCodeV2DemandWasixStartupAuthorities<number>({
      database:{ databasePath:dbPath, projectId:"project", sourceDirectory:source },
      wasixMetadataPath:metadataPath, strategyId:"demand-native", backendId:"demand",
      withExclusiveStartup:async run => { events.push("lock"); try { return await run() } finally { events.push("unlock") } },
      inspectStoppedHost:async () => { events.push("stopped"); return "stopped" },
      demand:{ prepare:async (sourceDirectory:string) => {
        events.push("demand"); assert.equal(sourceDirectory, source);
        return [{id:"owned",sourceDirectory:source,directory:child,hasCheckpoint:true}];
      } },
    });
    const run = (mode:"strict" | "restore-only" = "strict") => runStartupPreflight({
      ...create(), mode, launch:async () => { events.push("launch"); return 0 },
    });
    assert.equal((await run()).status,"launched");
    assert.equal(events.join(","),"lock,stopped,demand,launch,unlock");
    events.length=0;
    assert.equal((await run("restore-only")).status,"restored-only");
    assert.ok(!events.includes("launch"));
    events.length=0;
    await writeFile(metadataPath, format([{...active, lifecycle:"BROKEN"}]));
    await assert.rejects(run(), /WASIX metadata is inactive/);
    assert.ok(!events.includes("launch"));
    await writeFile(metadataPath, format([active]));
    events.length=0;
    db.prepare("INSERT INTO session_v2 VALUES (?,?,?)").run("other-project",null,1770000000000);
    await assert.rejects(run(), /Interrupted Sessions/);
    assert.ok(!events.includes("demand"));
    db.exec("DELETE FROM session_v2");
    await writeFile(metadataPath, format([active, {...active, workspaceReference:"opaque-other", workspaceDirectory:join(dir,"foreign"), backendId:"other"}]));
    assert.equal((await run()).status,"launched");
    await writeFile(metadataPath, format([{...active, workspaceReference:"opaque-demand"}]));
    await assert.rejects(run(), /metadata unavailable/);
    await writeFile(metadataPath, format([]));
    await assert.rejects(run(), /missing restored Demand/);
    await rm(metadataPath);
    await assert.rejects(run(), /metadata unavailable/);
    const target = join(dir,"target.json"); await writeFile(target,format([active]));
    if (process.platform !== "win32") {
      await symlink(target, metadataPath);
      await assert.rejects(createWasixOfflineMetadataReader({ metadataPath }).readPersistedIsolations(), /metadata unavailable/);
    }
  } finally {
    db?.close(); await rm(dir,{recursive:true,force:true});
  }
});
