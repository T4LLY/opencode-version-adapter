import {
  CAPABILITIES,
  UnsupportedCapabilityError,
  createOpenCodeServerPlugin,
  type WorktreeHostOperations,
} from "../../src/index.js";
import { createV2WorktreeHostOperations } from "../../src/adapters/v2/capabilities/worktree-operations.js";

function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

async function rejects(block: () => Promise<unknown>, match: RegExp): Promise<void> {
  let failure: unknown;
  try {
    await block();
  } catch (error) {
    failure = error;
  }
  assert(failure instanceof Error && match.test(failure.message), `Expected rejection matching ${match}`);
}

async function main(): Promise<void> {
  const calls: { method: string; input: unknown }[] = [];
  const operations = createV2WorktreeHostOperations({
    worktree: {
      async create(input) {
        calls.push({ method: "create", input });
        return { directory: "/worktrees/child" };
      },
      async list(input) {
        calls.push({ method: "list", input });
        return [{ directory: "/worktrees/child", strategy: "demand" }];
      },
      async refresh(input) {
        calls.push({ method: "refresh", input });
      },
      async remove(input) {
        calls.push({ method: "remove", input });
      },
    },
  });
  const created = await operations.create({ projectId: "project", name: "child", from: "/worktrees/parent" });
  assert(created.directory === "/worktrees/child", "create must return the host directory");
  const inventory = await operations.list("project");
  assert(inventory.length === 1 && inventory[0]?.strategy === "demand", "list must retain recorded strategy owner");
  await operations.refresh("project");
  await operations.remove({ projectId: "project", directory: created.directory, force: false });
  assert(JSON.stringify(calls) === JSON.stringify([
    { method: "create", input: { projectID: "project", name: "child", from: "/worktrees/parent" } },
    { method: "list", input: { projectID: "project" } },
    { method: "refresh", input: { projectID: "project" } },
    { method: "remove", input: { projectID: "project", directory: "/worktrees/child", force: false } },
  ]), "controller must use exact v2 project-scoped operation shapes");

  const beforeInvalid = calls.length;
  await rejects(() => operations.create({ projectId: "" }), /project ID/);
  await rejects(() => operations.remove({ projectId: "project", directory: "", force: false }), /directory/);
  assert(calls.length === beforeInvalid, "invalid input must never reach host");
  await rejects(async () => createV2WorktreeHostOperations({ worktree: { async create() { return {}; } } }), /create\/list\/refresh\/remove/);
  const defaults = createV2WorktreeHostOperations({ worktree: {
    async create() { return { directory: "/child" }; },
    async list() { return [{ directory: "/root" }, { directory: "/other", strategy: null }, { directory: "/child", strategy: "demand" }]; },
    async refresh() {},
    async remove() {},
  } });
  const normalized = await defaults.list("project");
  assert(normalized.map((entry) => entry.strategy).join(",") === ",,demand",
    "Host-default Worktrees (missing or null strategy) must normalize to the empty strategy");
  const invalid = createV2WorktreeHostOperations({ worktree: {
    async create() { return { directory: "/child" }; },
    async list() { return [{ directory: "/child", strategy: 7 }]; },
    async refresh() {},
    async remove() {},
  } });
  await rejects(() => invalid.list("project"), /strategy/);

  let received: WorktreeHostOperations | undefined;
  let requested = 0;
  const plugin = createOpenCodeServerPlugin({
    id: "worktree-host-operations",
    requiredCapabilities: [CAPABILITIES.worktreeOperations],
    createBindings({ worktreeOperations }) {
      received = worktreeOperations;
      return {};
    },
  });
  await plugin.setup({ worktree: {
    async create() { requested += 1; return { directory: "/child" }; },
    async list() { return []; },
    async refresh() {},
    async remove() {},
  } });
  assert(received !== undefined, "v2 binding factory must receive Worktree host control");
  await received.create({ projectId: "project" });
  assert(requested === 1, "binding must call the host Worktree API");

  let v1FactoryCalls = 0;
  const v1 = createOpenCodeServerPlugin({
    id: "worktree-host-operations-v1",
    requiredCapabilities: [CAPABILITIES.worktreeOperations],
    createBindings() { v1FactoryCalls += 1; return {}; },
  });
  let v1Failure: unknown;
  try { await v1.server({}); } catch (error) { v1Failure = error; }
  assert(v1Failure instanceof UnsupportedCapabilityError, "v1 Worktree host operations must be unsupported");
  assert(v1FactoryCalls === 0, "v1 preflight must reject before binding construction");

  let v2FactoryCalls = 0;
  const missing = createOpenCodeServerPlugin({
    id: "worktree-host-operations-missing",
    requiredCapabilities: [CAPABILITIES.worktreeOperations],
    createBindings() { v2FactoryCalls += 1; return {}; },
  });
  await rejects(async () => { await missing.setup({}); }, /context\.worktree\.create\/list\/refresh\/remove/);
  assert(v2FactoryCalls === 0, "v2 incomplete host must fail before binding construction");
}

void main();
