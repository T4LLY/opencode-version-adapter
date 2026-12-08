import { createV2ObservationReaderCapabilities } from "./capabilities/observation-readers.js";
import type { SemanticCapabilityBindings } from "../../contract/capability-bindings.js";
import { createV2Adapter, type V2Adapter } from "./adapter.js";
import type { V2AgentContext } from "./agent-domain.js";
import type { V2HostEventContext } from "./capabilities/host-event-delivery.js";
import { createV2AgentIntegration } from "./integration/agent.js";
import { createV2EventIntegration } from "./integration/event.js";
import { createV2LifecycleIntegration } from "./integration/lifecycle.js";
import { createV2SessionIntegration } from "./integration/session.js";
import { createV2ToolIntegration } from "./integration/tool.js";
import { createV2WorkspaceIntegration } from "./integration/workspace.js";
import type { V2WorktreeRegistrationContext } from "./capabilities/worktree-registration.js";
import type { V2WorktreeOperationsContext } from "./capabilities/worktree-operations.js";
import type { V2SessionHookContext } from "./session-model.js";
import type { V2LocationSessionCreationContext } from "./capabilities/location-session-creation.js";
import type { V2SessionInspectionContext } from "./capabilities/session-inspection.js";
import type { V2SessionNotificationContext } from "./capabilities/session-notification-delivery.js";
import type {
  V2CustomToolNamespace,
  V2CustomToolRegistrationContext,
} from "./capabilities/custom-tool-registration.js";
import { OPEN_CODE_V2_CAPABILITY_SUPPORT } from "./support.js";
import { createV2ExecutionObservationCapability } from "./capabilities/execution-observation.js";
import type { V2ToolHookContext } from "./tool-execution.js";

/**
 * Narrow structural host context required by the approved OpenCode v2 mappings.
 * No consumer policy or full Promise-plugin Context type crosses this boundary.
 */
export type V2IntegratedContext = V2HostEventContext &
  V2SessionHookContext &
  V2LocationSessionCreationContext &
  V2SessionInspectionContext &
  V2SessionNotificationContext &
  V2ToolHookContext &
  V2CustomToolRegistrationContext &
  V2AgentContext &
  V2WorktreeRegistrationContext &
  V2WorktreeOperationsContext;

/**
 * Consumer-owned semantic handlers for the supported v2 capabilities.
 *
 * Bindings are optional because one consumer normally requires only a subset of
 * the shared capability inventory. A required capability without its matching
 * binding still fails during adapter setup rather than becoming a no-op.
 */
type V2CapabilityBindingKey =
  | "lifecycleCleanup"
  | "executionObservation"
  | "hostEventDelivery"
  | "modelRequestGate"
  | "sessionAgentModelObservation"
  | "customToolRegistration"
  | "customToolExposure"
  | "toolBeforeExecution"
  | "successfulToolCompletion"
  | "agentRegistration"
  | "agentPermissionRules"
  | "worktreeRegistration";

export interface V2CapabilityBindings
  extends Pick<SemanticCapabilityBindings, V2CapabilityBindingKey> {}

/**
 * Merge domain integrations into the complete evidence-backed OpenCode v2
 * adapter. Domain modules own capability selection; this boundary preserves
 * category order and creates the generation adapter.
 */
export function createIntegratedV2Adapter(
  bindings: V2CapabilityBindings,
  toolNamespace?: V2CustomToolNamespace,
): V2Adapter<V2IntegratedContext> {
  return createV2Adapter({
    capabilities: OPEN_CODE_V2_CAPABILITY_SUPPORT,
    capabilityAdapters: [
      createV2LifecycleIntegration<V2IntegratedContext>(
        bindings.lifecycleCleanup,
      ),
      ...createV2EventIntegration<V2IntegratedContext>(
        bindings.hostEventDelivery,
      ),
      ...(bindings.executionObservation === undefined ? [] : [createV2ExecutionObservationCapability(bindings.executionObservation)]),
      ...createV2ObservationReaderCapabilities(),
      ...createV2SessionIntegration<V2IntegratedContext>(bindings),
      ...createV2ToolIntegration<V2IntegratedContext>(bindings, toolNamespace),
      ...createV2AgentIntegration<V2IntegratedContext>(bindings),
      ...createV2WorkspaceIntegration<V2IntegratedContext>(bindings),
    ],
  });
}
