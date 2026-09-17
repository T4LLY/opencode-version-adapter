import { CAPABILITIES } from "../../../contract/capabilities.js";
import type { Cleanup } from "../../../contract/lifecycle.js";
import type { V1CapabilityAdapter } from "../adapter.js";

/** Assemble the v1 lifecycle marker while leaving loader disposal ownership outside. */
export function createV1LifecycleIntegration<Context>(
  cleanup?: Cleanup,
): V1CapabilityAdapter<Context> {
  return {
    capability: CAPABILITIES.serverLifecycle,
    install() {
      return cleanup;
    },
  };
}
