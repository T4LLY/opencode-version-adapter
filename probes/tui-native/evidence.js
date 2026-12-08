import { appendFileSync, mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";

const rpcTypes = new Set([
  "rpc.unavailable", "rpc.method_not_found", "rpc.invalid_input",
  "rpc.invalid_output", "rpc.internal",
]);
const errorNames = new Set(["Error", "TypeError", "RangeError", "AbortError", "TimeoutError", "SyntaxError"]);

// Native RPC failures are often plain objects, not Error instances. Never log
// arbitrary message, data, stack, or paths from a host exception.
export function describeFailure(error) {
  const fields = { error: errorNames.has(error?.name) ? error.name : "unknown" };
  for (const candidate of [error, error?.error, error?.cause]) {
    if (rpcTypes.has(candidate?.type)) {
      fields.rpcType = candidate.type;
      break;
    }
  }
  const status = error?.status ?? error?.statusCode ?? error?.response?.status;
  if (Number.isInteger(status) && status >= 100 && status <= 599) fields.httpStatus = status;
  return fields;
}

export function createRecorder(side) {
  const directory = join(tmpdir(), "opencode-version-adapter", "tui-native");
  mkdirSync(directory, { recursive: true });
  const run = process.env.OVA_TUI_PROBE_RUN_ID;
  const id = typeof run === "string" && /^[a-f0-9]{32}$/i.test(run) ? run : randomUUID();
  const path = join(directory, `${side}-${id}.jsonl`);
  return (event, fields = {}) => appendFileSync(path, JSON.stringify({ event, ...fields }) + "\n");
}
