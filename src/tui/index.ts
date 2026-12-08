import { createAdapterHandle } from "../contract/lifecycle.js";
import type { Cleanup } from "../contract/lifecycle.js";
import type { TuiPluginDefinition, TuiPluginOptions } from "./contract.js";
import { createV2TuiAdapter } from "./v2.js";

export type { TuiAdapter, TuiCapability, TuiCommand, TuiPluginDefinition, TuiPluginOptions, TuiLocation, TuiSelection, TuiToast } from "./contract.js";

/** Independent V2 TUI boundary. Consumers export the returned definition from their own ./tui. */
export function createOpenCodeTuiPlugin(options: TuiPluginOptions): TuiPluginDefinition {
  return {
    id: options.id,
    async setup(context) {
      const runtime = createV2TuiAdapter(context, options.requiredCapabilities);
      let cleanup: Cleanup | void = undefined;
      try {
        cleanup = await options.setup(runtime.adapter);
        runtime.seal();
      } catch (error) {
        try { runtime.dispose(); } catch (disposeError) {
          try { await cleanup?.(); } catch (cleanupError) {
            throw new AggregateError([error, disposeError, cleanupError], "TUI setup and cleanup failed");
          }
          throw new AggregateError([error, disposeError], "TUI setup and disposal failed");
        }
        try { await cleanup?.(); } catch (cleanupError) {
          throw new AggregateError([error, cleanupError], "TUI setup and cleanup failed");
        }
        throw error;
      }
      const handle = createAdapterHandle(async () => {
        try { runtime.dispose(); } finally { await cleanup?.(); }
      });
      return () => handle.dispose();
    },
  };
}
