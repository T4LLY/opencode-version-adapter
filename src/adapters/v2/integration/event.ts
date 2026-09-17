import type { HostEventDelivery } from "../../../contract/host-event-delivery.js";
import type { V2CapabilityAdapter } from "../adapter.js";
import { createV2HostEventDeliveryCapability } from "../capabilities/host-event-delivery.js";

/** Assemble supported v2 event-domain capabilities. */
export function createV2EventIntegration<Context>(
  delivery?: HostEventDelivery,
): V2CapabilityAdapter<Context>[] {
  if (delivery === undefined) return [];
  return [
    createV2HostEventDeliveryCapability(
      delivery,
    ) as V2CapabilityAdapter<Context>,
  ];
}
