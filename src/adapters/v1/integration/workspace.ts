import type { SemanticCapabilityBindings } from "../../../contract/capability-bindings.js";
import {
  CAPABILITIES,
  type CapabilityId,
} from "../../../contract/capabilities.js";
import type { V1CapabilityAdapter } from "../adapter.js";
import { createV1WorkspaceCreationCapability } from "../capabilities/workspace-creation.js";
import { createV1WorkspaceRegistrationCapability } from "../capabilities/workspace-registration.js";

export interface V1WorkspaceIntegration<Context> {
  readonly workspaceCreation?: V1CapabilityAdapter<Context>;
  readonly workspaceRegistration?: V1CapabilityAdapter<Context>;
}

/** Assemble v1 workspace-domain setup capabilities. */
export function createV1WorkspaceIntegration<Context>(
  required: ReadonlySet<CapabilityId>,
  bindings: Pick<SemanticCapabilityBindings, "workspaceRegistration">,
): V1WorkspaceIntegration<Context> {
  const integration: {
    workspaceCreation?: V1CapabilityAdapter<Context>;
    workspaceRegistration?: V1CapabilityAdapter<Context>;
  } = {};

  if (required.has(CAPABILITIES.workspaceCreation)) {
    integration.workspaceCreation =
      createV1WorkspaceCreationCapability() as V1CapabilityAdapter<Context>;
  }

  if (
    required.has(CAPABILITIES.workspaceRegistration) &&
    bindings.workspaceRegistration !== undefined
  ) {
    integration.workspaceRegistration = createV1WorkspaceRegistrationCapability(
      bindings.workspaceRegistration,
    ) as V1CapabilityAdapter<Context>;
  }

  return integration;
}
