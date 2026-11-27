import {
  CAPABILITIES,
  CAPABILITY_SUPPORT,
  type CapabilitySupportMap,
} from "../../contract/capabilities.js";

/**
 * Evidence-backed OpenCode v2 support classification.
 *
 * The original mappings are pinned to v2.0.3. The location Session, Session
 * inspection, and Worktree mappings are verified against the v2 migration
 * surface used by the local OpenCode v2 E2E. Legacy v1 Workspace semantics and
 * global subagent-depth control remain explicitly unsupported.
 */
export const OPEN_CODE_V2_CAPABILITY_SUPPORT = Object.freeze({
  [CAPABILITIES.serverLifecycle]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.toolCatalog]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.vcsDiff]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.executionObservation]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.hostEventDelivery]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.modelRequestGate]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.sessionAgentModelObservation]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.toolBeforeExecution]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.successfulToolCompletion]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.agentRegistration]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.agentPermissionRules]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.subagentDepth]: CAPABILITY_SUPPORT.unsupported,
  [CAPABILITIES.workspaceRegistration]: CAPABILITY_SUPPORT.unsupported,
  [CAPABILITIES.worktreeRegistration]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.worktreeOperations]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.workspaceCreation]: CAPABILITY_SUPPORT.unsupported,
  [CAPABILITIES.rootSessionCreation]: CAPABILITY_SUPPORT.unsupported,
  [CAPABILITIES.locationSessionCreation]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.sessionInspection]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.sessionTopology]: CAPABILITY_SUPPORT.unsupported,
  [CAPABILITIES.customToolRegistration]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.sessionNotificationDelivery]: CAPABILITY_SUPPORT.native,
} satisfies CapabilitySupportMap);
