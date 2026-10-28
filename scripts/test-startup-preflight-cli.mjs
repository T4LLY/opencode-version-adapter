import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawn } from "node:child_process";

const binary = resolve("bin/opencode-preflight.mjs");

function execute(args) {
  return new Promise((res, rej) => {
    const child = spawn(process.execPath, [binary, ...args], {stdio: ["ignore", "pipe", "pipe"]});
    let stderr = "";
    child.stderr.on("data", chunk => { stderr += chunk.toString(); });
    child.once("error", rej);
    child.once("exit", (code, signal) => res({code, signal, stderr}));
  });
}

async function caseInDirectory(fn) {
  const directory = await mkdtemp(join(tmpdir(), "ova-startup-cli-"));
  try {
    const modulePath = join(directory, "trusted.mjs");
    const hostOutput = join(directory, "host-started");
    await writeFile(modulePath, `
      export const startupPreflight = {
        sourceDirectory:"/source", strategyId:"demand", backendId:"wasix",
        withExclusiveStartup: async (run) => run(),
        inspectOfflineHost: async () => ({process:"stopped",exclusive:true,interruptedSessions:"none"}),
        restore: async () => ([{id:"1", sourceDirectory:"/source", directory:"/writer", hasCheckpoint:true}]),
        readPersistedHostWorktrees: async () => ([{strategy:"demand",directory:"/writer"}]),
        readPersistedIsolations: async () => ([{backendId:"wasix",directory:"/writer",lifecycle:"ACTIVE",visibility:"staged"}]),
      }
    `);
    const command = [process.execPath, "-e", `require('node:fs').writeFileSync(${JSON.stringify(hostOutput)},'started')`];
    await fn({modulePath, hostOutput, command});
  } finally { await rm(directory, {recursive:true, force:true}); }
}

async function exists(path) { try { await access(path); return true; } catch { return false; } }

test("CLI refuses restored Writers that cannot be handed to an external Host", async () => caseInDirectory(async ({modulePath,hostOutput,command}) => {
  const result = await execute(["--composition",modulePath,"--mode","strict","--",...command]);
  assert.equal(result.code,1,result.stderr);
  assert.match(result.stderr,/cannot inherit Demand Writer leases/);
  assert.equal(await exists(hostOutput),false);
}));

test("CLI launches a new/empty source without inherited Writer leases", async () => caseInDirectory(async ({modulePath,hostOutput,command}) => {
  let source = await import("node:fs/promises").then(fs => fs.readFile(modulePath,"utf8"));
  source = source.replace('restore: async () => ([{id:"1", sourceDirectory:"/source", directory:"/writer", hasCheckpoint:true}])', 'restore: async () => ([])');
  source = source.replace('readPersistedHostWorktrees: async () => ([{strategy:"demand",directory:"/writer"}])', 'readPersistedHostWorktrees: async () => ([])');
  source = source.replace('readPersistedIsolations: async () => ([{backendId:"wasix",directory:"/writer",lifecycle:"ACTIVE",visibility:"staged"}])', 'readPersistedIsolations: async () => ([])');
  await writeFile(modulePath,source);
  const result=await execute(["--composition",modulePath,"--mode","strict","--",...command]);
  assert.equal(result.code,0,result.stderr);
  assert.equal(await exists(hostOutput),true);
}));

test("CLI rejects invalid input without starting Host", async () => caseInDirectory(async ({modulePath,hostOutput,command}) => {
  const result = await execute(["--composition",modulePath,"--mode","bad","--",...command]);
  assert.equal(result.code,1);
  assert.equal(await exists(hostOutput),false);
}));

test("CLI restore-only never launches Host", async () => caseInDirectory(async ({modulePath,hostOutput}) => {
  const result = await execute(["--composition",modulePath,"--mode","restore-only"]);
  assert.equal(result.code,0,result.stderr);
  assert.equal(await exists(hostOutput),false);
}));

test("CLI blocks if the offline inventory provider fails", async () => caseInDirectory(async ({modulePath,hostOutput,command}) => {
  let source = await import('node:fs/promises').then(fs => fs.readFile(modulePath,'utf8'));
  source = source.replace('directory:"/writer",lifecycle:"ACTIVE"','directory:"/wrong",lifecycle:"ACTIVE"');
  await writeFile(modulePath, source);
  const result = await execute(["--composition",modulePath,"--mode","strict","--",...command]);
  assert.equal(result.code,1);
  assert.match(result.stderr,/WASIX metadata/);
  assert.equal(await exists(hostOutput),false);
}));
