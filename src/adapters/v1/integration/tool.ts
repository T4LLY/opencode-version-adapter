import type { SemanticCapabilityBindings } from "../../../contract/capability-bindings.js";
import {
  CAPABILITIES,
  type CapabilityId,
} from "../../../contract/capabilities.js";
import { AdapterInitializationError } from "../../../contract/errors.js";
import type { V1CapabilityAdapter } from "../adapter.js";
import {
  createV1CustomToolRegistration,
  type V1ToolRegistration,
} from "../capabilities/custom-tool-registration.js";
import {
  createV1SuccessfulToolCompletionHook,
  type V1ToolExecuteAfterHook,
} from "../capabilities/successful-tool-completion.js";
import {
  createV1ToolBeforeExecutionHook,
  type V1ToolExecuteBeforeHook,
} from "../capabilities/tool-before-execution.js";
import { createPassiveV1Capability } from "../passive-capability.js";

export interface V1ToolIntegration<Context> {
  readonly customToolRegistration?: V1CapabilityAdapter<Context>;
  readonly toolBeforeExecution?: V1CapabilityAdapter<Context>;
  readonly successfulToolCompletion?: V1CapabilityAdapter<Context>;
  readonly registration?: V1ToolRegistration;
  readonly beforeExecution?: V1ToolExecuteBeforeHook;
  readonly afterExecution?: V1ToolExecuteAfterHook;
}

/** Assemble v1 tool-domain registration and execution hooks. */
export function createV1ToolIntegration<Context>(
  required: ReadonlySet<CapabilityId>,
  bindings: Pick<
    SemanticCapabilityBindings,
    | "customToolRegistration"
    | "customToolExposure"
    | "toolBeforeExecution"
    | "successfulToolCompletion"
  >,
): V1ToolIntegration<Context> {
  const integration: {
    customToolRegistration?: V1CapabilityAdapter<Context>;
    toolBeforeExecution?: V1CapabilityAdapter<Context>;
    successfulToolCompletion?: V1CapabilityAdapter<Context>;
    registration?: V1ToolRegistration;
    beforeExecution?: V1ToolExecuteBeforeHook;
    afterExecution?: V1ToolExecuteAfterHook;
  } = {};

  if (
    required.has(CAPABILITIES.customToolRegistration) &&
    bindings.customToolRegistration !== undefined
  ) {
    if (bindings.customToolExposure?.codemode === true) {
      throw new AdapterInitializationError("OpenCode V1 does not support requested native Code Mode exposure");
    }
    integration.customToolRegistration = createPassiveV1Capability(
      CAPABILITIES.customToolRegistration,
    );
    integration.registration = createV1CustomToolRegistration(
      bindings.customToolRegistration,
    );
  }

  if (
    required.has(CAPABILITIES.toolBeforeExecution) &&
    bindings.toolBeforeExecution !== undefined
  ) {
    integration.toolBeforeExecution = createPassiveV1Capability(
      CAPABILITIES.toolBeforeExecution,
    );
    integration.beforeExecution = createV1ToolBeforeExecutionHook(
      bindings.toolBeforeExecution,
    );
  }

  if (
    required.has(CAPABILITIES.successfulToolCompletion) &&
    bindings.successfulToolCompletion !== undefined
  ) {
    integration.successfulToolCompletion = createPassiveV1Capability(
      CAPABILITIES.successfulToolCompletion,
    );
    integration.afterExecution = createV1SuccessfulToolCompletionHook(
      bindings.successfulToolCompletion,
    );
  }

  return integration;
}
