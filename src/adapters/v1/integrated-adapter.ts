import type { SemanticCapabilityBindings } from "../../contract/capability-bindings.js";
import type { RequiredCapabilities } from "../../contract/capabilities.js";
import type { DiagnosticReporter } from "../../contract/diagnostics.js";
import type { V1SessionInspectionContext } from "./capabilities/session-inspection.js";
import type { V1SessionTopologyContext } from "./capabilities/session-topology.js";
import type { V1DisposeHook } from "./capabilities/server-lifecycle.js";
import { createV1DisposeHook } from "./capabilities/server-lifecycle.js";
import type { V1WorkspaceRegistrationContext } from "./capabilities/workspace-registration.js";
import type { V1WorkspaceCreationContext } from "./capabilities/workspace-creation.js";
import type { V1RootSessionCreationContext } from "./capabilities/root-session-creation.js";
import type { V1SessionNotificationContext } from "./capabilities/session-notification-delivery.js";
import { createV1Adapter, type V1CapabilityAdapter } from "./adapter.js";
import type { V1ToolRegistration } from "./capabilities/custom-tool-registration.js";
import type { V1EventHook } from "./capabilities/host-event-delivery.js";
import type { V1ToolExecuteAfterHook } from "./capabilities/successful-tool-completion.js";
import type { V1ToolExecuteBeforeHook } from "./capabilities/tool-before-execution.js";
import type { V1ChatParamsHook } from "./chat-params.js";
import type { V1ConfigHook } from "./config.js";
import { resolveV1DiagnosticReporter, type V1DiagnosticContext } from "./diagnostics.js";
import { createV1AgentIntegration } from "./integration/agent.js";
import { createV1EventIntegration } from "./integration/event.js";
import { createV1LifecycleIntegration } from "./integration/lifecycle.js";
import { createV1SessionIntegration } from "./integration/session.js";
import { createV1ToolIntegration } from "./integration/tool.js";
import { createV1WorkspaceIntegration } from "./integration/workspace.js";
import { OPEN_CODE_V1_CAPABILITY_SUPPORT } from "./support.js";

/** Consumer-owned semantic handlers for the approved OpenCode v1 capability set. */
export interface V1CapabilityBindings extends SemanticCapabilityBindings {}

/** Narrow v1 PluginInput subset required by the approved mappings. */
export type V1IntegratedContext = V1WorkspaceRegistrationContext &
  V1SessionInspectionContext &
  V1SessionTopologyContext &
  V1WorkspaceCreationContext &
  V1RootSessionCreationContext &
  V1SessionNotificationContext &
  V1DiagnosticContext;

/** Narrow v1 Hooks subset emitted by the integrated server mapping. */
export interface V1IntegratedHooks {
  readonly dispose: V1DisposeHook;
  readonly tool?: V1ToolRegistration;
  readonly event?: V1EventHook;
  readonly "chat.params"?: V1ChatParamsHook;
  readonly "tool.execute.before"?: V1ToolExecuteBeforeHook;
  readonly "tool.execute.after"?: V1ToolExecuteAfterHook;
  readonly config?: V1ConfigHook;
}

export type V1IntegratedServerPlugin = (
  context: V1IntegratedContext,
) => Promise<V1IntegratedHooks>;

export interface V1IntegratedServerOptions {
  readonly requiredCapabilities: RequiredCapabilities;
  readonly bindings: V1CapabilityBindings;
  readonly diagnostics?: DiagnosticReporter;
}

/**
 * Merge domain integrations into one evidence-backed v1 server plugin.
 * Domain files build the mapping pieces; this module owns only their stable
 * install order, native hook merge, and final generation-adapter creation.
 */
export function createIntegratedV1ServerPlugin(
  options: V1IntegratedServerOptions,
): V1IntegratedServerPlugin {
  const required = new Set(options.requiredCapabilities);
  const lifecycle = createV1LifecycleIntegration<V1IntegratedContext>(
    options.bindings.lifecycleCleanup,
  );
  const tool = createV1ToolIntegration<V1IntegratedContext>(
    required,
    options.bindings,
  );
  const session = createV1SessionIntegration<V1IntegratedContext>(
    required,
    options.bindings,
  );
  const event = createV1EventIntegration<V1IntegratedContext>(
    required,
    options.bindings.hostEventDelivery,
  );
  const agent = createV1AgentIntegration<V1IntegratedContext>(
    required,
    options.bindings,
  );
  const workspace = createV1WorkspaceIntegration<V1IntegratedContext>(
    required,
    options.bindings,
  );

  const capabilityAdapters: V1CapabilityAdapter<V1IntegratedContext>[] = [
    lifecycle,
  ];

  // Preserve the established v1 setup sequence exactly. In particular,
  // workspace registration remains the final commit-like capability.
  pushIfDefined(capabilityAdapters, tool.customToolRegistration);
  pushIfDefined(capabilityAdapters, session.sessionInspection);
  pushIfDefined(capabilityAdapters, session.sessionTopology);
  pushIfDefined(capabilityAdapters, event.hostEventDelivery);
  pushIfDefined(capabilityAdapters, session.sessionAgentModelObservation);
  pushIfDefined(capabilityAdapters, session.modelRequestGate);
  pushIfDefined(capabilityAdapters, tool.toolBeforeExecution);
  pushIfDefined(capabilityAdapters, tool.successfulToolCompletion);
  pushIfDefined(capabilityAdapters, agent.agentRegistration);
  pushIfDefined(capabilityAdapters, agent.agentPermissionRules);
  pushIfDefined(capabilityAdapters, agent.subagentDepth);
  pushIfDefined(capabilityAdapters, workspace.workspaceCreation);
  pushIfDefined(capabilityAdapters, session.rootSessionCreation);
  pushIfDefined(capabilityAdapters, session.sessionNotificationDelivery);
  pushIfDefined(capabilityAdapters, workspace.workspaceRegistration);

  const hooks: {
    tool?: V1ToolRegistration;
    event?: V1EventHook;
    "chat.params"?: V1ChatParamsHook;
    "tool.execute.before"?: V1ToolExecuteBeforeHook;
    "tool.execute.after"?: V1ToolExecuteAfterHook;
    config?: V1ConfigHook;
  } = {};
  if (tool.registration !== undefined) hooks.tool = tool.registration;
  if (event.hook !== undefined) hooks.event = event.hook;
  if (session.chatParams !== undefined) hooks["chat.params"] = session.chatParams;
  if (tool.beforeExecution !== undefined) {
    hooks["tool.execute.before"] = tool.beforeExecution;
  }
  if (tool.afterExecution !== undefined) {
    hooks["tool.execute.after"] = tool.afterExecution;
  }
  if (agent.config !== undefined) hooks.config = agent.config;

  const adapter = createV1Adapter<V1IntegratedContext>({
    capabilities: OPEN_CODE_V1_CAPABILITY_SUPPORT,
    capabilityAdapters,
  });

  return async (context) => {
    const handle = await adapter.setup({
      context,
      requiredCapabilities: options.requiredCapabilities,
      diagnostics: resolveV1DiagnosticReporter(context, options.diagnostics),
    });

    return {
      ...hooks,
      dispose: createV1DisposeHook(handle),
    };
  };
}

function pushIfDefined<Context>(
  target: V1CapabilityAdapter<Context>[],
  capability: V1CapabilityAdapter<Context> | undefined,
): void {
  if (capability !== undefined) target.push(capability);
}
