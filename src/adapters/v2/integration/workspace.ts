import type { SemanticCapabilityBindings } from "../../../contract/capability-bindings.js";
import type { V2CapabilityAdapter } from "../adapter.js";
import { createV2WorktreeRegistrationCapability } from "../capabilities/worktree-registration.js";

/** Assemble supported v2 workspace-domain capabilities. */
export function createV2WorkspaceIntegration<Context>(
  bindings: Pick<SemanticCapabilityBindings, "worktreeRegistration">,
): V2CapabilityAdapter<Context>[] {
  if (bindings.worktreeRegistration === undefined) return [];
  return [
    createV2WorktreeRegistrationCapability(
      bindings.worktreeRegistration,
    ) as V2CapabilityAdapter<Context>,
  ];
}
