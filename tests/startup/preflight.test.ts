import {
  runStartupPreflight, verifyOfflineWorktreeReadiness, assertExternalHostWriterSafety, StartupPreflightError,
  type StartupPreflightInput,
} from "../../src/startup/preflight.js";

function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}
function equal(a: unknown, b: unknown, message: string): void { assert(a === b, message); }
const source = "/projects/sample";
const child = "/workspaces/a";
const restored = [{ id: "a", sourceDirectory: source, directory: child, hasCheckpoint: true }];
const host = [{ directory: child, strategy: "demand-native" }];
const isolation = [{ directory: child, backendId: "demand", lifecycle: "ACTIVE", visibility: "staged" }];
type Options = StartupPreflightInput<number>;
function setup(log: string[], mode: Options["mode"] = "strict"): Options {
  return {
    mode, sourceDirectory: source, strategyId: "demand-native", backendId: "demand",
    withExclusiveStartup: async <T>(run: () => Promise<T>) => {
      log.push("lock");
      try { return await run(); } finally { log.push("unlock"); }
    },
    inspectOfflineHost: async () => {
      log.push("inspect");
      return { process: "stopped", exclusive: true, interruptedSessions: "none" };
    },
    restore: async () => { log.push("restore"); return restored; },
    readPersistedHostWorktrees: async () => { log.push("host"); return host; },
    readPersistedIsolations: async () => { log.push("wasix"); return isolation; },
    launch: async () => { log.push("launch"); return 9; },
  };
}
async function fails(label: string, options: Options, reason?: string): Promise<void> {
  try { await runStartupPreflight(options); }
  catch (error: unknown) {
    assert(error instanceof StartupPreflightError, `${label}: unexpected error: ${String(error)}`);
    if (reason) assert(error.message.includes(reason), `${label}: unexpected diagnostic: ${error.message}`);
    return;
  }
  throw new Error(`${label}: should have refused startup`);
}
const log: string[] = [];
try {
  assertExternalHostWriterSafety(restored);
  throw new Error("external child launch must be refused");
} catch (error) {
  assert(error instanceof StartupPreflightError && error.message.includes("cannot inherit"), "Writer lease is not transferable");
}
assertExternalHostWriterSafety([]);
const result = await runStartupPreflight(setup(log));
assert(result.status === "launched" && result.result === 9, "successful admission returns host status");
equal(log.join(","), "lock,inspect,restore,host,wasix,launch,unlock", "must launch while guarded");

for (const value of ["running", "unknown"] as const) {
  const trace: string[] = [];
  const options = setup(trace);
  await fails(value, { ...options, inspectOfflineHost: async () => ({ process: value, exclusive: true, interruptedSessions: "none" }) }, "stopped");
  equal(trace.join(","), "lock,unlock", "running/unknown Host must block before restore");
}
await fails("competing process", { ...setup([]), inspectOfflineHost: async () => ({ process: "stopped", exclusive: false, interruptedSessions: "none" }) });
for (const interruptedSessions of ["present", "unknown"] as const) {
  const trace: string[] = [];
  const options = setup(trace);
  await fails(`strict ${interruptedSessions}`, { ...options, inspectOfflineHost: async () => ({ process: "stopped", exclusive: true, interruptedSessions }) });
  assert(!trace.includes("restore") && !trace.includes("launch"), "strict rejects auto-resume before restoration");
}
await fails("resume unknown", {
  ...setup([], "allow-resume"),
  inspectOfflineHost: async () => ({ process: "stopped", exclusive: true, interruptedSessions: "unknown" }),
});
const optIn = await runStartupPreflight({
  ...setup([], "allow-resume"),
  inspectOfflineHost: async () => ({ process: "stopped", exclusive: true, interruptedSessions: "present" }),
});
assert(optIn.status === "launched", "explicit opt-in permits known interrupted sessions");
const repairTrace: string[] = [];
const repair = await runStartupPreflight({
  ...setup(repairTrace, "restore-only"),
  inspectOfflineHost: async () => ({ process: "stopped", exclusive: true, interruptedSessions: "unknown" }),
});
assert(repair.status === "restored-only", "repair must never claim Host Ready");
assert(!repairTrace.includes("host") && !repairTrace.includes("wasix") && !repairTrace.includes("launch"), "restore-only cannot start host");
for (const invalid of [
  { name: "no checkpoint", restore: [{...restored[0], hasCheckpoint:false}] },
  { name: "wrong source", restore: [{...restored[0], sourceDirectory:"/wrong"}] },
  { name: "duplicate", restore: [...restored, {...restored[0],id:"b"}] },
]) {
  const trace: string[] = [];
  await fails(invalid.name, {...setup(trace), restore: async () => invalid.restore});
  assert(!trace.includes("launch"), `${invalid.name}: must not launch`);
}
for (const invalid of [
  {name:"missing Host", host:[]},
  {name:"duplicate Host", host:[...host, ...host]},
  {name:"wrong Host strategy", host:[{...host[0],strategy:"wrong"}]},
]) {
  await fails(invalid.name, {...setup([]), readPersistedHostWorktrees: async () => invalid.host});
}
for (const invalid of [
  {name:"missing WASIX", isolation:[]},
  {name:"inactive WASIX", isolation:[{...isolation[0],lifecycle:"BROKEN"}]},
  {name:"wrong visibility", isolation:[{...isolation[0],visibility:"live"}]},
  {name:"duplicate WASIX", isolation:[...isolation,...isolation]},
]) {
  await fails(invalid.name, {...setup([]), readPersistedIsolations: async () => invalid.isolation});
}
verifyOfflineWorktreeReadiness({sourceDirectory:source, strategyId:"demand-native", backendId:"demand", restored:[], host:[], isolation:[]});
try {
  await runStartupPreflight({...setup([]), readPersistedHostWorktrees: async () => {throw new Error("offline Host records unavailable");}});
  throw new Error("Provider error swallowed");
} catch (e) {
  equal((e as Error).message, "offline Host records unavailable", "provider error propagation");
}
let invoked = false;
try {
  await runStartupPreflight({...setup([]), launch: async () => {invoked=true; throw new Error("host exit");}});
  throw new Error("Launch error swallowed");
} catch (error) {
  equal((error as Error).message, "host exit", "Host process error must propagate");
}
assert(invoked, "launch failure must be observed");
console.log("PASS: strict / opt-in / restore-only startup guards and inventories");
