import type { SemanticCapabilityBindings } from "../../../contract/capability-bindings.js";
import type { V2CapabilityAdapter } from "../adapter.js";
import {
  createV2CustomToolRegistrationCapability,
  type V2CustomToolNamespace,
} from "../capabilities/custom-tool-registration.js";
import { createV2SuccessfulToolCompletionCapability } from "../capabilities/successful-tool-completion.js";
import { createV2ToolBeforeExecutionCapability } from "../capabilities/tool-before-execution.js";

/** Assemble supported v2 tool-domain capabilities in stable install order. */
export function createV2ToolIntegration<Context>(
  bindings: Pick<
    SemanticCapabilityBindings,
    "customToolRegistration" | "customToolExposure" | "toolBeforeExecution" | "successfulToolCompletion"
  >,
  namespace?: V2CustomToolNamespace,
): V2CapabilityAdapter<Context>[] {
  const capabilities: V2CapabilityAdapter<Context>[] = [];
  if (bindings.customToolRegistration !== undefined) {
    capabilities.push(
      createV2CustomToolRegistrationCapability(
        bindings.customToolRegistration,
        namespace,
        bindings.customToolExposure,
      ) as V2CapabilityAdapter<Context>,
    );
  }
  if (bindings.toolBeforeExecution !== undefined) {
    capabilities.push(
      createV2ToolBeforeExecutionCapability(
        bindings.toolBeforeExecution,
      ) as V2CapabilityAdapter<Context>,
    );
  }
  if (bindings.successfulToolCompletion !== undefined) {
    capabilities.push(
      createV2SuccessfulToolCompletionCapability(
        bindings.successfulToolCompletion,
      ) as V2CapabilityAdapter<Context>,
    );
  }
  return capabilities;
}
