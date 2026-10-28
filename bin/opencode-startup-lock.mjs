#!/usr/bin/env node
import { initializeSqliteStartupGate } from "../dist/startup/sqlite-startup-lock.js";

try {
  if (process.argv.length !== 4 || process.argv[2] !== "init") {
    throw new Error("Usage: opencode-startup-lock init <absolute-database-path>");
  }
  await initializeSqliteStartupGate(process.argv[3]);
} catch (error) {
  console.error(error instanceof Error ? `Startup gate initialization refused: ${error.message}` : "Startup gate initialization refused");
  process.exitCode = 1;
}
