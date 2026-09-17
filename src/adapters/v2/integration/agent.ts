import type { SemanticCapabilityBindings } from "../../../contract/capability-bindings.js";
import type { V2CapabilityAdapter } from "../adapter.js";
import { createV2AgentPermissionRulesCapability } from "../capabilities/agent-permission-rules.js";
import { createV2AgentRegistrationCapability } from "../capabilities/agent-registration.js";

/** Assemble supported v2 agent-domain capabilities in stable install order. */
export function createV2AgentIntegration<Context>(
  bindings: Pick<
    SemanticCapabilityBindings,
    "agentRegistration" | "agentPermissionRules"
  >,
): V2CapabilityAdapter<Context>[] {
  const capabilities: V2CapabilityAdapter<Context>[] = [];
  if (bindings.agentRegistration !== undefined) {
    capabilities.push(
      createV2AgentRegistrationCapability(
        bindings.agentRegistration,
      ) as V2CapabilityAdapter<Context>,
    );
  }
  if (bindings.agentPermissionRules !== undefined) {
    capabilities.push(
      createV2AgentPermissionRulesCapability(
        bindings.agentPermissionRules,
      ) as V2CapabilityAdapter<Context>,
    );
  }
  return capabilities;
}
