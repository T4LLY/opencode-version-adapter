import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile, symlink, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { initializeSqliteStartupGate, createSqliteStartupGate } from "../dist/startup/sqlite-startup-lock.js";

async function inDirectory(run) {
  const root = await mkdtemp(join(tmpdir(), "ova-startup-gate-"));
  try { return await run(root); } finally { await rm(root, { recursive: true, force: true }); }
}

function subprocess(args, onReady) {
  const child = spawn(process.execPath, args, {stdio:["ignore","pipe","pipe"]});
  let output="", error="";
  child.stdout.on("data", data => {output += data.toString(); if (output.includes("LOCKED")) onReady?.();});
  child.stderr.on("data", data => {error += data.toString();});
  const done = new Promise((resolve, reject) => {
    child.once("error",reject);
    child.once("exit",(code, signal) => resolve({code,signal,output,error}));
  });
  return {child,done};
}

async function ownerProcess(path) {
  const uri = pathToFileURL(resolve("dist/startup/sqlite-startup-lock.js")).href;
  const code = `import {createSqliteStartupGate} from ${JSON.stringify(uri)};\n` +
    `await createSqliteStartupGate(${JSON.stringify(path)})(async()=>{console.log('LOCKED'); await new Promise(()=>setInterval(()=>{},1000))});`;
  let ready;
  const readyPromise = new Promise(resolve => {ready=resolve;});
  const proc = subprocess(["--input-type=module","-e",code], ready);
  await Promise.race([readyPromise, proc.done.then(x => {throw new Error(`Lock owner terminated early: ${x.error}`);})]);
  return proc;
}

test("gate rejects an absent file, duplicate initialization and symlink", async () => inDirectory(async root => {
  const path = join(root,"startup.db");
  await assert.rejects(createSqliteStartupGate(path)(async()=>{}));
  await initializeSqliteStartupGate(path);
  await assert.rejects(initializeSqliteStartupGate(path), {code: "EEXIST"});
  const alias = join(root,"alias.db");
  try {
    await symlink(path, alias, "file");
    await assert.rejects(createSqliteStartupGate(alias)(async()=>{}), /regular SQLite file/);
  } catch (error) {
    // Some Windows machines disallow symlink creation without Developer Mode.
    if (process.platform !== "win32" || !["EPERM", "EACCES"].includes(error?.code)) throw error;
  }
  assert.ok((await readFile(path)).length > 0);
}));

test("gate holds across awaited callback and releases on success and failure", async () => inDirectory(async root => {
  const path = join(root,"startup.db");
  await initializeSqliteStartupGate(path);
  const gate = createSqliteStartupGate(path);
  await gate(async () => {
    await assert.rejects(gate(async()=>{}), /competing startup/);
  });
  await assert.rejects(gate(async()=>{throw new Error("intentional");}), /intentional/);
  await gate(async()=>{});
}));

test("real separate process cannot enter gate and crash releases lock", async () => inDirectory(async root => {
  const path = join(root,"startup.db");
  await initializeSqliteStartupGate(path);
  const {child,done} = await ownerProcess(path);
  try {
    await assert.rejects(createSqliteStartupGate(path)(async()=>{}), /competing startup/);
  } finally {
    child.kill("SIGKILL");
    await done;
  }
  await createSqliteStartupGate(path)(async()=>{});
}));

test("CLI --lock-db prevents a second launch and unlocks after Host exit", async () => inDirectory(async root => {
  const path=join(root,"startup.db"), modulePath=join(root,"trusted.mjs"), hit=join(root,"started.txt");
  await initializeSqliteStartupGate(path);
  await writeFile(modulePath, `export const startupPreflight={
    sourceDirectory:"/source",strategyId:"demand",backendId:"demand",
    withExclusiveStartup: async run=>run(),
    inspectOfflineHost:async()=>({process:"stopped",exclusive:true,interruptedSessions:"none"}),
    restore:async()=>[{id:"a",sourceDirectory:"/source",directory:"/child",hasCheckpoint:true}],
    readPersistedHostWorktrees:async()=>[{strategy:"demand",directory:"/child"}],
    readPersistedIsolations:async()=>[{backendId:"demand",directory:"/child",lifecycle:"ACTIVE",visibility:"staged"}]
  };`);
  const cli=resolve("bin/opencode-preflight.mjs");
  const args=[cli,"--composition",modulePath,"--mode","strict","--lock-db",path,"--"];
  const hostCode=`require('node:fs').appendFileSync(${JSON.stringify(hit)}, 'x')`;
  await createSqliteStartupGate(path)(async()=> {
    const blocked=subprocess([...args,process.execPath,"-e",hostCode]);
    const result=await blocked.done;
    assert.equal(result.code,1,result.error);
    assert.match(result.error,/competing startup/);
  });
  const passed=subprocess([...args,process.execPath,"-e",hostCode]);
  const result=await passed.done;
  assert.equal(result.code,0,result.error);
  assert.equal(await readFile(hit,"utf8"),"x");
}));
