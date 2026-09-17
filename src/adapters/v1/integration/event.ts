import {
  CAPABILITIES,
  type CapabilityId,
} from "../../../contract/capabilities.js";
import type { HostEventDelivery } from "../../../contract/host-event-delivery.js";
import {
  createV1HostEventHook,
  type V1EventHook,
} from "../capabilities/host-event-delivery.js";
import type { V1CapabilityAdapter } from "../adapter.js";
import { createPassiveV1Capability } from "../passive-capability.js";

export interface V1EventIntegration<Context> {
  readonly hostEventDelivery?: V1CapabilityAdapter<Context>;
  readonly hook?: V1EventHook;
}

/** Assemble v1 event-domain capability markers and hooks. */
export function createV1EventIntegration<Context>(
  required: ReadonlySet<CapabilityId>,
  delivery?: HostEventDelivery,
): V1EventIntegration<Context> {
  if (
    !required.has(CAPABILITIES.hostEventDelivery) ||
    delivery === undefined
  ) {
    return {};
  }

  return {
    hostEventDelivery: createPassiveV1Capability(
      CAPABILITIES.hostEventDelivery,
    ),
    hook: createV1HostEventHook(delivery),
  };
}
