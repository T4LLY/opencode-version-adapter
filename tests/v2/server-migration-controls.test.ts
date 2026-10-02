import {
  CAPABILITIES,
  UnsupportedCapabilityError,
  createOpenCodeServerPlugin,
} from "../../src/index.js";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function main(): Promise<void> {
  const sessionCalls: unknown[] = [];
  let addedWorktree = false;
  let disposed = 0;
  const plugin = createOpenCodeServerPlugin({
    id: "v2-migration-controls",
    requiredCapabilities: [
      CAPABILITIES.locationSessionCreation,
      CAPABILITIES.sessionInspection,
      CAPABILITIES.worktreeRegistration,
    ],
    async createBindings({ locationSessionCreation, sessionInspection }) {
      assert(locationSessionCreation !== undefined, "v2 binding factory must receive location Session creation");
      assert(sessionInspection !== undefined, "v2 binding factory must receive Session inspection");
      const created = await locationSessionCreation.create({ directory: "C:/demand/workspace" });
      const inspected = await sessionInspection.get(created.id);
      assert(inspected.directory === "C:/demand/workspace", "v2 Session inspection must preserve location directory");
      return {
        worktreeRegistration: {
          strategy: {
            id: "demand-runtime",
            async create(input) {
              return { directory: input.suggestedDirectory };
            },
            async remove() {},
            async list(sourceDirectory) {
              return [{ directory: sourceDirectory, type: "root" as const }];
            },
          },
        },
      };
    },
  });

  const cleanup = await plugin.setup({
    session: {
      async create(input: unknown) {
        sessionCalls.push(input);
        return { id: "session-v2", location: { directory: "C:/demand/workspace" } };
      },
      async get(input: { sessionID: string }) {
        return { id: input.sessionID, location: { directory: "C:/demand/workspace" } };
      },
    },
    worktree: {
      async transform(callback: (editor: { add(): void }) => void) {
        callback({
          add() {
            addedWorktree = true;
          },
        });
        return {
          async dispose() {
            disposed += 1;
          },
        };
      },
    },
  });

  assert(sessionCalls.length === 1, "v2 binding controllers must remain usable during binding construction");
  assert(addedWorktree, "v2 server setup must install the returned Worktree strategy");
  await cleanup?.();
  assert(disposed === 1, "v2 server cleanup must dispose the Worktree transform");

  let v1FactoryCalls = 0;
  const v1 = createOpenCodeServerPlugin({
    id: "v1-rejects-v2-migration-controls",
    requiredCapabilities: [CAPABILITIES.locationSessionCreation],
    createBindings() {
      v1FactoryCalls += 1;
      return {};
    },
  });
  let v1Error: unknown;
  try {
    await v1.server({});
  } catch (error) {
    v1Error = error;
  }
  assert(v1Error instanceof UnsupportedCapabilityError, "v1 must reject V2-only location Session creation");
  assert(v1FactoryCalls === 0, "v1 unsupported preflight must run before consumer binding construction");
}

void main();
