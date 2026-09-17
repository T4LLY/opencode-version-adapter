import type { Cleanup } from "../../../contract/lifecycle.js";
import type { V2CapabilityAdapter } from "../adapter.js";
import { createV2ServerLifecycleCapability } from "../capabilities/server-lifecycle.js";

/** Assemble the v2 lifecycle capability. */
export function createV2LifecycleIntegration<Context>(
  cleanup?: Cleanup,
): V2CapabilityAdapter<Context> {
  return createV2ServerLifecycleCapability<Context>(cleanup);
}
