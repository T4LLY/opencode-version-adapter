import type { CapabilityId } from "../../contract/capabilities.js";
import type { V1CapabilityAdapter } from "./adapter.js";

/** Create a v1 setup marker for a capability whose behavior lives in native hooks. */
export function createPassiveV1Capability<Context>(
  capability: CapabilityId,
): V1CapabilityAdapter<Context> {
  return {
    capability,
    install() {},
  };
}
