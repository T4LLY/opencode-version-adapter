import type { SemanticCapabilityBindings } from "../../../contract/capability-bindings.js";
import type { V2CapabilityAdapter } from "../adapter.js";
import { createV2WorktreeRegistrationCapability } from "../capabilities/worktree-registration.js";
import { createV2WorktreeHostOperationsCapability } from "../capabilities/worktree-operations.js";

/** Assemble supported v2 workspace-domain capabilities. */
export function createV2WorkspaceIntegration<Context>(
  bindings: Pick<SemanticCapabilityBindings, "worktreeRegistration">,
): V2CapabilityAdapter<Context>[] {
  const capabilities: V2CapabilityAdapter<Context>[] = [
    createV2WorktreeHostOperationsCapability() as V2CapabilityAdapter<Context>,
  ];
  if (bindings.worktreeRegistration !== undefined) {
    capabilities.push(createV2WorktreeRegistrationCapability(
      bindings.worktreeRegistration,
    ) as V2CapabilityAdapter<Context>);
  }
  return capabilities;
}
