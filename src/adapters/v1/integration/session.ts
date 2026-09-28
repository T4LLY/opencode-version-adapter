import type { SemanticCapabilityBindings } from "../../../contract/capability-bindings.js";
import {
  CAPABILITIES,
  type CapabilityId,
} from "../../../contract/capabilities.js";
import type { V1CapabilityAdapter } from "../adapter.js";
import { createV1ModelRequestGateHandler } from "../capabilities/model-request-gate.js";
import { createV1RootSessionCreationCapability } from "../capabilities/root-session-creation.js";
import { createV1SessionNotificationDeliveryCapability } from "../capabilities/session-notification-delivery.js";
import { createV1SessionAgentModelObservationHandler } from "../capabilities/session-agent-model-observation.js";
import {
  createV1ChatParamsHook,
  type V1ChatParamsHandler,
  type V1ChatParamsHook,
} from "../chat-params.js";
import { createPassiveV1Capability } from "../passive-capability.js";

export interface V1SessionIntegration<Context> {
  readonly sessionInspection?: V1CapabilityAdapter<Context>;
  readonly sessionTopology?: V1CapabilityAdapter<Context>;
  readonly sessionAgentModelObservation?: V1CapabilityAdapter<Context>;
  readonly modelRequestGate?: V1CapabilityAdapter<Context>;
  readonly rootSessionCreation?: V1CapabilityAdapter<Context>;
  readonly sessionNotificationDelivery?: V1CapabilityAdapter<Context>;
  readonly chatParams?: V1ChatParamsHook;
}

/** Assemble v1 session-domain capability markers and shared chat.params composition. */
export function createV1SessionIntegration<Context>(
  required: ReadonlySet<CapabilityId>,
  bindings: Pick<
    SemanticCapabilityBindings,
    "sessionAgentModelObservation" | "modelRequestGate"
  >,
): V1SessionIntegration<Context> {
  const integration: {
    sessionInspection?: V1CapabilityAdapter<Context>;
    sessionTopology?: V1CapabilityAdapter<Context>;
    sessionAgentModelObservation?: V1CapabilityAdapter<Context>;
    modelRequestGate?: V1CapabilityAdapter<Context>;
    rootSessionCreation?: V1CapabilityAdapter<Context>;
    sessionNotificationDelivery?: V1CapabilityAdapter<Context>;
    chatParams?: V1ChatParamsHook;
  } = {};

  if (required.has(CAPABILITIES.sessionInspection)) {
    integration.sessionInspection = createPassiveV1Capability(
      CAPABILITIES.sessionInspection,
    );
  }

  if (required.has(CAPABILITIES.sessionTopology)) {
    integration.sessionTopology = createPassiveV1Capability(
      CAPABILITIES.sessionTopology,
    );
  }

  const handlers: V1ChatParamsHandler[] = [];
  if (
    required.has(CAPABILITIES.sessionAgentModelObservation) &&
    bindings.sessionAgentModelObservation !== undefined
  ) {
    integration.sessionAgentModelObservation = createPassiveV1Capability(
      CAPABILITIES.sessionAgentModelObservation,
    );
    handlers.push(
      createV1SessionAgentModelObservationHandler(
        bindings.sessionAgentModelObservation,
      ),
    );
  }

  if (
    required.has(CAPABILITIES.modelRequestGate) &&
    bindings.modelRequestGate !== undefined
  ) {
    integration.modelRequestGate = createPassiveV1Capability(
      CAPABILITIES.modelRequestGate,
    );
    handlers.push(createV1ModelRequestGateHandler(bindings.modelRequestGate));
  }

  if (handlers.length > 0) {
    integration.chatParams = createV1ChatParamsHook(handlers);
  }

  if (required.has(CAPABILITIES.rootSessionCreation)) {
    integration.rootSessionCreation =
      createV1RootSessionCreationCapability() as V1CapabilityAdapter<Context>;
  }

  if (required.has(CAPABILITIES.sessionNotificationDelivery)) {
    integration.sessionNotificationDelivery =
      createV1SessionNotificationDeliveryCapability() as V1CapabilityAdapter<Context>;
  }

  return integration;
}
