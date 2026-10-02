export {
  OPEN_CODE_V2_GENERATION,
  createV2Adapter,
  type V2Adapter,
  type V2AdapterDefinition,
  type V2AdapterSetupInput,
  type V2CapabilityAdapter,
} from "./adapter.js";

export { OPEN_CODE_V2_CAPABILITY_SUPPORT } from "./support.js";

export {
  createIntegratedV2Adapter,
  type V2CapabilityBindings,
  type V2IntegratedContext,
} from "./integrated-adapter.js";

export {
  createV2ServerDefinition,
  createV2ServerLifecycleCapability,
  type V2ServerDefinition,
} from "./capabilities/server-lifecycle.js";

export {
  createV2HostEventDeliveryCapability,
  type V2EventDomain,
  type V2HostEventContext,
} from "./capabilities/host-event-delivery.js";

export {
  createV2ModelRequestGateCapability,
} from "./capabilities/model-request-gate.js";

export {
  createV2SessionAgentModelObservationCapability,
} from "./capabilities/session-agent-model-observation.js";

export {
  type V2SessionHookContext,
  type V2SessionHookDomain,
  type V2SessionHooks,
  type V2SessionHookRegistration,
  type V2SessionModelIdentityInput,
} from "./session-model.js";

export {
  createV2CustomToolRegistrationCapability,
  type V2CustomToolContent,
  type V2CustomToolContext,
  type V2CustomToolRegistrationContext,
  type V2CustomToolResult,
  type V2ToolEditor,
  type V2ToolInfo,
  type V2ToolTransformRegistration,
} from "./capabilities/custom-tool-registration.js";

export { createV2ToolBeforeExecutionCapability } from "./capabilities/tool-before-execution.js";

export { createV2SuccessfulToolCompletionCapability } from "./capabilities/successful-tool-completion.js";

export {
  type V2ToolExecuteAfterEvent,
  type V2ToolExecuteBeforeEvent,
  type V2ToolHookContext,
  type V2ToolHookDomain,
  type V2ToolHookRegistration,
  type V2ToolHooks,
} from "./tool-execution.js";

export {
  applyV2AgentDefinition,
  createV2AgentRegistrationCapability,
  toV2AgentModelRef,
} from "./capabilities/agent-registration.js";

export {
  type V2AgentContext,
  type V2AgentDomain,
  type V2AgentEditor,
  type V2AgentInfo,
  type V2AgentListLocation,
  type V2AgentListResult,
  type V2AgentModelRef,
  type V2AgentPermissionRule,
  type V2AgentRegistrationHandle,
} from "./agent-domain.js";

export { unwrapV2AgentListResult } from "./agent-list.js";

export {
  createV2SessionNotificationDelivery,
  createV2SessionNotificationDeliveryCapability,
  type V2SessionNotificationContext,
} from "./capabilities/session-notification-delivery.js";

export {
  createV2AgentPermissionRulesCapability,
  toV2AgentPermissionRules,
} from "./capabilities/agent-permission-rules.js";
export {
  createV2LocationSessionCreationCapability,
  createV2LocationSessionCreator,
  type V2LocationSessionCreationContext,
} from "./capabilities/location-session-creation.js";

export {
  createV2SessionInspectionCapability,
  createV2SessionInspector,
  toV2SessionInfo,
  type V2SessionInspectionContext,
} from "./capabilities/session-inspection.js";

export {
  createV2WorktreeRegistrationCapability,
  type V2WorktreeRegistrationContext,
} from "./capabilities/worktree-registration.js";
