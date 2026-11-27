/**
 * Shared semantic capabilities proven by the Phase 0 consumer/runtime survey.
 *
 * These identifiers describe consumer-visible behavior, not OpenCode hook names.
 * TUI and best-effort client logging are intentionally absent from this surface.
 */
export const CAPABILITIES = Object.freeze({
  serverLifecycle: "server-lifecycle",
  toolCatalog: "tool-catalog",
  vcsDiff: "vcs-diff",
  executionObservation: "execution-observation",
  hostEventDelivery: "host-event-delivery",
  modelRequestGate: "model-request-gate",
  sessionAgentModelObservation: "session-agent-model-observation",
  toolBeforeExecution: "tool-before-execution",
  successfulToolCompletion: "successful-tool-completion",
  agentRegistration: "agent-registration",
  agentPermissionRules: "agent-permission-rules",
  subagentDepth: "subagent-depth",
  workspaceRegistration: "workspace-registration",
  worktreeRegistration: "worktree-registration",
  worktreeOperations: "worktree-operations",
  workspaceCreation: "workspace-creation",
  rootSessionCreation: "root-session-creation",
  locationSessionCreation: "location-session-creation",
  sessionInspection: "session-inspection",
  sessionTopology: "session-topology",
  customToolRegistration: "custom-tool-registration",
  sessionNotificationDelivery: "session-notification-delivery",
} as const);

export type CapabilityId = (typeof CAPABILITIES)[keyof typeof CAPABILITIES];
