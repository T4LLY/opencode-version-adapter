import type { SemanticCapabilityBindings } from "../../../contract/capability-bindings.js";
import {
  CAPABILITIES,
  type CapabilityId,
} from "../../../contract/capabilities.js";
import type { V1CapabilityAdapter } from "../adapter.js";
import { createV1AgentPermissionRulesHandler } from "../capabilities/agent-permission-rules.js";
import { createV1AgentRegistrationHandler } from "../capabilities/agent-registration.js";
import { createV1SubagentDepthHandler } from "../capabilities/subagent-depth.js";
import {
  createV1ConfigHook,
  type V1ConfigHandler,
  type V1ConfigHook,
} from "../config.js";
import { createPassiveV1Capability } from "../passive-capability.js";

export interface V1AgentIntegration<Context> {
  readonly agentRegistration?: V1CapabilityAdapter<Context>;
  readonly agentPermissionRules?: V1CapabilityAdapter<Context>;
  readonly subagentDepth?: V1CapabilityAdapter<Context>;
  readonly config?: V1ConfigHook;
}

/** Assemble v1 agent-domain capability markers and shared config composition. */
export function createV1AgentIntegration<Context>(
  required: ReadonlySet<CapabilityId>,
  bindings: Pick<
    SemanticCapabilityBindings,
    "agentRegistration" | "agentPermissionRules" | "subagentDepth"
  >,
): V1AgentIntegration<Context> {
  const integration: {
    agentRegistration?: V1CapabilityAdapter<Context>;
    agentPermissionRules?: V1CapabilityAdapter<Context>;
    subagentDepth?: V1CapabilityAdapter<Context>;
    config?: V1ConfigHook;
  } = {};
  const handlers: V1ConfigHandler[] = [];

  if (
    required.has(CAPABILITIES.agentRegistration) &&
    bindings.agentRegistration !== undefined
  ) {
    integration.agentRegistration = createPassiveV1Capability(
      CAPABILITIES.agentRegistration,
    );
    handlers.push(createV1AgentRegistrationHandler(bindings.agentRegistration));
  }

  if (
    required.has(CAPABILITIES.agentPermissionRules) &&
    bindings.agentPermissionRules !== undefined
  ) {
    integration.agentPermissionRules = createPassiveV1Capability(
      CAPABILITIES.agentPermissionRules,
    );
    handlers.push(
      createV1AgentPermissionRulesHandler(bindings.agentPermissionRules),
    );
  }

  if (
    required.has(CAPABILITIES.subagentDepth) &&
    bindings.subagentDepth !== undefined
  ) {
    integration.subagentDepth = createPassiveV1Capability(
      CAPABILITIES.subagentDepth,
    );
    handlers.push(createV1SubagentDepthHandler(bindings.subagentDepth));
  }

  if (handlers.length > 0) {
    integration.config = createV1ConfigHook(handlers);
  }

  return integration;
}
