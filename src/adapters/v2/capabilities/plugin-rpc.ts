import type { PluginRpcController, PluginRpcDefinition } from "../../../contract/plugin-rpc.js";
import { createAdapterHandle } from "../../../contract/lifecycle.js";

interface Registration {
  dispose(): Promise<void>;
  events: { emit(name: string, data: Readonly<Record<string, unknown>>): Promise<void> };
}
type NativeHandlers = Readonly<Record<string, (input: unknown) => Promise<unknown>>>;
interface Domain {
  register(definition: PluginRpcDefinition, handlers: NativeHandlers): Promise<Registration>;
}

/** Own registrations independently of consumer setup, including partial failure. */
export function createV2PluginRpc(context: unknown) {
  if (!context || typeof context !== "object") return undefined;
  const rpc = Reflect.get(context, "rpc") as Domain | undefined;
  if (typeof rpc?.register !== "function") return undefined;
  const registrations: Registration[] = [];
  let sealed = false;
  let disposed = false;
  const handle = createAdapterHandle(async () => {
    sealed = true;
    disposed = true;
    const errors: unknown[] = [];
    for (const registration of registrations.reverse()) {
      try { await registration.dispose(); } catch (error) { errors.push(error); }
    }
    registrations.length = 0;
    if (errors.length) throw new AggregateError(errors, "RPC cleanup failed");
  });
  const controller: PluginRpcController = {
    async register(definition, handlers) {
      if (sealed) throw new Error("RPC registration is limited to binding setup");
      // OpenCode 2.4.4 requires a Promise even for synchronous consumer handlers.
      const nativeHandlers: NativeHandlers = Object.fromEntries(
        Object.entries(handlers).map(([name, handler]) => [name, async (input: unknown) => handler(input)]),
      );
      const registration = await rpc.register(definition, nativeHandlers);
      if (sealed) {
        await registration.dispose();
        throw new Error("RPC setup already ended");
      }
      registrations.push(registration);
      return {
        async emit(name, data) {
          if (disposed) throw new Error("RPC registration disposed");
          await registration.events.emit(name, data);
        },
      };
    },
  };
  return { controller, seal() { sealed = true; }, dispose: () => handle.dispose() };
}
