import { randomUUID } from "node:crypto";
import { definition } from "./rpc.js";
import { createRecorder, describeFailure } from "./evidence.js";

export async function setupServer(context, record) {
  const generation = randomUUID();
  const directory = context.location?.directory;
  record("server-setup", { generation, hasDirectory: typeof directory === "string" && !!directory, hasRegister: typeof context.rpc?.register === "function" });
  let stage = "location";
  try {
    if (typeof directory !== "string" || !directory) throw new Error("Missing server location.directory");
    stage = "register";
    const registration = await context.rpc.register(definition, {
      // The native Promise API requires Promise-returning RPC handlers.
      read: async ({ value }) => {
        record("server-read", { generation, value: value === "alpha" || value === "beta" ? value : "unexpected" });
        const output = { value, generation, directory };
        record("server-return", { generation, value: value === "alpha" || value === "beta" ? value : "unexpected" });
        return output;
      },
    });
    record("server-registered", { generation });
    return async () => {
      try { await registration.dispose(); record("server-cleanup", { generation }); }
      catch (error) { record("server-failure", { generation, stage: "cleanup", ...describeFailure(error) }); throw error; }
    };
  } catch (error) {
    record("server-failure", { generation, stage, ...describeFailure(error) });
    throw error;
  }
}

export default {
  id: "ova-native-tui-probe",
  setup(context) { return setupServer(context, createRecorder("server")); },
};
