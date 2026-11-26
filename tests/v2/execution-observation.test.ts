import assert from "node:assert/strict";
import { test } from "node:test";
import { createV2ExecutionObservationCapability, readObservationLocation } from "../../src/adapters/v2/capabilities/execution-observation.js";
import type { ExecutionObservation } from "../../src/contract/execution-observation.js";

function host(fail?: string) {
  const callbacks = new Map<string, (event: unknown) => void>();
  const disposed: string[] = [];
  const domain = { async hook(name: string, callback: (event: unknown) => void) {
    if (name === fail) throw Error("registration failure");
    callbacks.set(name, callback);
    return { async dispose() { disposed.push(name); } };
  } };
  return { context: { session: domain, tool: domain, location: { directory: "/project", project: { directory: "/project", id: "p" } } }, callbacks, disposed };
}
const event = { sessionID: "s", messageID: "m", id: "c", tool: "shell", agent: "a", codemode: true, input: { command: "echo" } };
test("detached prompt and complete tool identity; failure does not block host", async () => {
  const h = host();
  const observations: ExecutionObservation[] = [];
  const warnings: string[] = [];
  const cleanup = await createV2ExecutionObservationCapability(o => {
    observations.push(o);
    if (o.kind === "tool.error") throw Error("consumer failure");
  }).install(h.context, d => { warnings.push(d.code); });
  assert.equal(readObservationLocation(h.context).projectDirectory, "/project");
  h.callbacks.get("prompt")!({ sessionID: "s", messageID: "u", prompt: { text: "hello" }, delivery: "steer" });
  h.callbacks.get("execute.before")!(event);
  h.callbacks.get("execute.after")!({ ...event, status: "completed", result: { content: "done" } });
  h.callbacks.get("execute.after")!({ ...event, status: "error", error: { message: "failed" } });
  h.callbacks.get("experimental.model.resolve")!({ sessionID: "s", agent: "a", kind: "request", model: { id: "candidate" } });
  h.callbacks.get("experimental.idle")!({ sessionID: "s", background: [] });
  event.input.command = "changed";
  assert.deepEqual(observations.map(o => o.kind), ["prompt", "tool.before", "tool.completed", "tool.error", "model.resolve", "idle"]);
  assert.equal((observations[1] as { input: { command: string } }).input.command, "echo");
  assert.equal(warnings.length, 1);
  await cleanup?.();
  h.callbacks.get("execute.before")!(event);
  assert.equal(observations.length, 6);
  assert.deepEqual(h.disposed, ["execute.after", "execute.before", "experimental.model.resolve", "experimental.idle", "prompt"]);
});
test("rollback on partial installation", async () => {
  const h = host("execute.after");
  await assert.rejects(async () => createV2ExecutionObservationCapability(() => {}).install(h.context));
  assert.deepEqual(h.disposed, ["execute.before", "experimental.model.resolve", "experimental.idle", "prompt"]);
});
