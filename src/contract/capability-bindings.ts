import type { ExecutionObserver } from "./execution-observation.js";
import type { AgentPermissionRulesProvider } from "./agent-permission.js";
import type { AgentRegistration } from "./agent-registration.js";
import type { CustomToolExposure, CustomToolRegistration } from "./custom-tool.js";
import type { HostEventDelivery } from "./host-event-delivery.js";
import type { Cleanup } from "./lifecycle.js";
import type {
  ModelRequestGate,
  SessionAgentModelObserver,
} from "./model-request.js";
import type { SubagentDepthRequirement } from "./subagent-depth.js";
import type {
  SuccessfulToolCompletion,
  ToolBeforeExecution,
} from "./tool-execution.js";
import type { WorkspaceRegistration } from "./workspace-registration.js";
import type { WorktreeRegistration } from "./worktree-registration.js";

/** Shared semantic binding inventory; generation adapters expose supported subsets. */
export interface SemanticCapabilityBindings {
  readonly customToolRegistration?: CustomToolRegistration;
  readonly customToolExposure?: CustomToolExposure;
  readonly lifecycleCleanup?: Cleanup;
  readonly executionObservation?: ExecutionObserver;
  readonly hostEventDelivery?: HostEventDelivery;
  readonly modelRequestGate?: ModelRequestGate;
  readonly sessionAgentModelObservation?: SessionAgentModelObserver;
  readonly toolBeforeExecution?: ToolBeforeExecution;
  readonly successfulToolCompletion?: SuccessfulToolCompletion;
  readonly agentRegistration?: AgentRegistration;
  readonly agentPermissionRules?: AgentPermissionRulesProvider;
  readonly subagentDepth?: SubagentDepthRequirement;
  readonly workspaceRegistration?: WorkspaceRegistration;
  readonly worktreeRegistration?: WorktreeRegistration;
}
