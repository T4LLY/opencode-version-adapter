import type { SemanticCapabilityBindings } from "../../../contract/capability-bindings.js";
import type { V2CapabilityAdapter } from "../adapter.js";
import { createV2LocationSessionCreationCapability } from "../capabilities/location-session-creation.js";
import { createV2ModelRequestGateCapability } from "../capabilities/model-request-gate.js";
import { createV2SessionAgentModelObservationCapability } from "../capabilities/session-agent-model-observation.js";
import { createV2SessionInspectionCapability } from "../capabilities/session-inspection.js";
import { createV2SessionNotificationDeliveryCapability } from "../capabilities/session-notification-delivery.js";

/** Assemble supported v2 session-domain capabilities in stable install order. */
export function createV2SessionIntegration<Context>(
  bindings: Pick<
    SemanticCapabilityBindings,
    "modelRequestGate" | "sessionAgentModelObservation"
  >,
): V2CapabilityAdapter<Context>[] {
  const capabilities: V2CapabilityAdapter<Context>[] = [
    createV2LocationSessionCreationCapability() as V2CapabilityAdapter<Context>,
    createV2SessionInspectionCapability() as V2CapabilityAdapter<Context>,
    createV2SessionNotificationDeliveryCapability() as V2CapabilityAdapter<Context>,
  ];
  if (bindings.modelRequestGate !== undefined) {
    capabilities.push(
      createV2ModelRequestGateCapability(
        bindings.modelRequestGate,
      ) as V2CapabilityAdapter<Context>,
    );
  }
  if (bindings.sessionAgentModelObservation !== undefined) {
    capabilities.push(
      createV2SessionAgentModelObservationCapability(
        bindings.sessionAgentModelObservation,
      ) as V2CapabilityAdapter<Context>,
    );
  }
  return capabilities;
}
