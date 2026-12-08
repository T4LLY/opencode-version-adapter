export {
  AGENT_PERMISSION_ACTIONS,
  type AgentPermissionAction,
  type AgentPermissionPatternRule,
  type AgentPermissionRuleGroup,
  type AgentPermissionRules,
  type AgentPermissionRulesByAgent,
  type AgentPermissionRulesProvider,
} from "./contract/agent-permission.js";

export {
  AGENT_MODES,
  type AgentDefinition,
  type AgentDefinitions,
  type AgentMode,
  type AgentModelSelection,
  type AgentRegistration,
  type AgentRegistrationContext,
} from "./contract/agent-registration.js";

export {
  CAPABILITIES,
  CAPABILITY_SUPPORT,
  assertRequiredCapabilitiesSupported,
  normalizeRequiredCapabilities,
  type CapabilityId,
  type CapabilitySupport,
  type CapabilitySupportMap,
  type RequiredCapabilities,
} from "./contract/capabilities.js";

export { type V2CustomToolNamespace } from "./adapters/v2/capabilities/custom-tool-registration.js";

export {
  type CustomToolArgument,
  type CustomToolArguments,
  type CustomToolAttachment,
  type CustomToolBooleanArgument,
  type CustomToolDefinition,
  type CustomToolExecutionContext,
  type CustomToolExposure,
  type CustomToolMetadataUpdate,
  type CustomToolNumberArgument,
  type CustomToolPermissionRequest,
  type CustomToolRegistration,
  type CustomToolResult,
  type CustomToolStringArgument,
} from "./contract/custom-tool.js";

export {
  SessionNotFoundError,
  type SessionInfo,
  type SessionInspector,
} from "./contract/session-inspection.js";

export { type SessionTopology } from "./contract/session-topology.js";

export {
  ADAPTER_DIAGNOSTIC_SEVERITY,
  type AdapterDiagnostic,
  type AdapterDiagnosticSeverity,
  type DiagnosticReporter,
} from "./contract/diagnostics.js";


export {
  type SubagentDepthRequirement,
} from "./contract/subagent-depth.js";

export {
  ADAPTER_ERROR_CATEGORY,
  AdapterInitializationError,
  InvalidHostContextError,
  UnsupportedCapabilityError,
  VersionAdapterError,
  type AdapterErrorCategory,
} from "./contract/errors.js";
export {
  type SuccessfulToolCompletion,
  type SuccessfulToolCompletionInput,
  type ToolBeforeExecution,
  type ToolBeforeExecutionInput,
} from "./contract/tool-execution.js";

export {
  type LocalWorkspaceTarget,
  type WorkspaceAdapter,
  type WorkspaceCreationContext,
  type WorkspaceInfo,
  type WorkspaceRegistration,
} from "./contract/workspace-registration.js";

export {
  type WorkspaceCreateRequest,
  type WorkspaceCreator,
  WorkspaceCreationRollbackError,
} from "./contract/workspace-creation.js";

export {
  type RootSessionCreateRequest,
  type RootSessionCreator,
  type RootSessionInfo,
} from "./contract/root-session-creation.js";

export {
  type LocationSessionCreateRequest,
  type LocationSessionCreator,
  type LocationSessionInfo,
} from "./contract/location-session-creation.js";

export {
  type WorktreeHostCreateRequest,
  type WorktreeHostRemoveRequest,
  type WorktreeHostEntry,
  type WorktreeHostOperations,
} from "./contract/worktree-operations.js";

export {
  type WorktreeCreateInput,
  type WorktreeCreateResult,
  type WorktreeListEntry,
  type WorktreeOperationContext,
  type WorktreeRegistration,
  type WorktreeRemoveInput,
  type WorktreeStrategy,
} from "./contract/worktree-registration.js";

export {
  type HostEventDelivery,
  type HostEventDeliveryContext,
} from "./contract/host-event-delivery.js";

export {
  SESSION_NOTIFICATION_BUSY_STEER,
  type SessionNotificationBusySteer,
  type SessionNotificationDelivery,
  type SessionNotificationInput,
} from "./contract/session-notification-delivery.js";

export {
  createAdapterHandle,
  type AdapterHandle,
  type Cleanup,
  type MaybePromise,
} from "./contract/lifecycle.js";

export {
  type ModelRequestGate,
  type ModelRequestIdentity,
  type SessionAgentModelObserver,
} from "./contract/model-request.js";

export {
  createOpenCodeServerPlugin,
  type OpenCodeServerBindings,
  type OpenCodeServerBindingsContext,
  type OpenCodeServerBindingsFactory,
  type OpenCodeNativeContext,
  type OpenCodeServerNativeBindingsContext,
  type OpenCodeServerNativeBindingsFactory,
  type OpenCodeServerPluginModule,
  type OpenCodeServerPluginOptions,
} from "./server-plugin.js";

export {
  OfflineHostInspectionError,
  type InterruptedSessions,
  type PersistedHostWorktree,
} from "./contract/offline-host.js";

export {
  createOpenCodeV2OfflineReaders,
  type OpenCodeV2OfflineDatabaseOptions, type OpenCodeV2OfflineReaders,
} from "./adapters/v2/offline-readers.js";

export { type ExecutionObservation, type ExecutionObserver, type ObservationLocation } from "./contract/execution-observation.js";

export type { PluginRpcController, PluginRpcDefinition, PluginRpcHandlers, PluginRpcPublisher } from "./contract/plugin-rpc.js";

export type { ToolCatalog, McpToolIdentity, VcsDiffReader, WorkingDiffEntry } from "./contract/observation-readers.js";
