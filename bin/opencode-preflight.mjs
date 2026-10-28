#!/usr/bin/env node
import { spawn } from "node:child_process";
import { realpath } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { pathToFileURL } from "node:url";
import { runStartupPreflight, assertExternalHostWriterSafety } from "../dist/startup/preflight.js";
import { createSqliteStartupGate } from "../dist/startup/sqlite-startup-lock.js";

function parse(argv) {
  let modulePath;
  let mode;
  let lockDatabase;
  let i = 0;
  for (; i < argv.length; i++) {
    const part = argv[i];
    if (part === "--") { i++; break; }
    if (part === "--composition" && argv[i + 1]) modulePath = argv[++i];
    else if (part === "--mode" && argv[i + 1]) mode = argv[++i];
    else if (part === "--lock-db" && argv[i + 1]) lockDatabase = argv[++i];
    else throw new Error(`Unexpected argument: ${part}`);
  }
  if (!modulePath || !isAbsolute(modulePath)) throw new Error("--composition requires an absolute path to a trusted .mjs module");
  if (!["strict", "allow-resume", "restore-only"].includes(mode)) throw new Error("--mode must be strict, allow-resume or restore-only");
  const command = argv.slice(i);
  if (mode !== "restore-only" && command.length === 0) throw new Error("Host command is required after --");
  if (mode === "restore-only" && command.length !== 0) throw new Error("restore-only does not accept a Host command");
  if (lockDatabase !== undefined && !isAbsolute(lockDatabase)) throw new Error("--lock-db requires an absolute path");
  return { modulePath, mode, command, lockDatabase };
}

/** No shell. A Windows .cmd wrapper is not an executable; use a binary or node entrypoint. */
function launchHost(command) {
  return new Promise((resolve, reject) => {
    const child = spawn(command[0], command.slice(1), { shell: false, stdio: "inherit" });
    child.once("error", reject);
    child.once("exit", (status, signal) => {
      if (signal) reject(new Error(`Host exited from signal ${signal}`));
      else resolve(status ?? 1);
    });
  });
}

async function main() {
  const { modulePath, mode, command, lockDatabase } = parse(process.argv.slice(2));
  const resolved = await realpath(modulePath);
  if (resolved !== modulePath) throw new Error("Trusted composition path must be canonical (no symlink)");
  const composition = await import(pathToFileURL(resolved).href);
  if (!composition || !composition.startupPreflight || typeof composition.startupPreflight !== "object") {
    throw new Error("Composition must export startupPreflight options");
  }
  const { startupPreflight } = composition;
  // The composition never supplies its own launcher or overrides the CLI mode.
  const { launch: _ignored, mode: _ignoredMode, ...options } = startupPreflight;
  // The verified local SQLite lock takes precedence over a composition lock.
  // Stopped-Host inspection remains mandatory and must be independently trustworthy.
  const withExclusiveStartup = lockDatabase === undefined
    ? options.withExclusiveStartup
    : (run) => createSqliteStartupGate(lockDatabase)(() => options.withExclusiveStartup(run));
  const outcome = await runStartupPreflight({
    ...options, withExclusiveStartup, mode,
    ...(mode === "restore-only" ? {} : { launch: (restored) => { assertExternalHostWriterSafety(restored); return launchHost(command); } }),
  });
  if (outcome.status === "restored-only") return 0;
  return outcome.result;
}

try {
  process.exitCode = await main();
} catch (error) {
  console.error(error instanceof Error ? `OpenCode preflight blocked: ${error.message}` : "OpenCode preflight blocked");
  process.exitCode = 1;
}
