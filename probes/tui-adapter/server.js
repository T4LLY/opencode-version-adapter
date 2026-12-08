import { randomUUID } from "node:crypto";
import { createOpenCodeServerPlugin } from "../../dist/index.js";
import { definition } from "./rpc.js";
import { createRecorder } from "../tui-native/evidence.js";

export default {
  id: definition.id,
  async setup(context) {
    const record = createRecorder("server");
    const generation = randomUUID();
    const directory = context.location?.directory;
    if (typeof directory !== "string" || !directory) throw new Error("Missing directory");
    const plugin = createOpenCodeServerPlugin({
      id: definition.id, requiredCapabilities: [], optionalPluginRpc: true,
      async createBindings({ pluginRpc }) {
        if (!pluginRpc) throw new Error("Missing plugin RPC");
        // Deliberately synchronous: the OVA server bridge must return a Promise.
        await pluginRpc.register(definition, { read({ value }) {
          record("server-read", { generation, value });
          return { value, generation, directory };
        } });
        record("server-registered", { generation });
        return {};
      },
    });
    const cleanup = await plugin.setup(context);
    return async () => { await cleanup?.(); record("server-cleanup", { generation }); };
  },
};
