import {
  CAPABILITIES,
  CAPABILITY_SUPPORT,
  type CapabilitySupportMap,
} from "../../contract/capabilities.js";

/**
 * Evidence-backed OpenCode v1.18.30 support classification for the approved
 * Phase 0 semantic capability set.
 */
export const OPEN_CODE_V1_CAPABILITY_SUPPORT = Object.freeze({
  [CAPABILITIES.serverLifecycle]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.toolCatalog]: CAPABILITY_SUPPORT.unsupported,
  [CAPABILITIES.vcsDiff]: CAPABILITY_SUPPORT.unsupported,
  [CAPABILITIES.executionObservation]: CAPABILITY_SUPPORT.unsupported,
  [CAPABILITIES.hostEventDelivery]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.modelRequestGate]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.sessionAgentModelObservation]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.toolBeforeExecution]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.successfulToolCompletion]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.agentRegistration]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.agentPermissionRules]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.subagentDepth]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.workspaceRegistration]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.worktreeRegistration]: CAPABILITY_SUPPORT.unsupported,
  [CAPABILITIES.worktreeOperations]: CAPABILITY_SUPPORT.unsupported,
  [CAPABILITIES.workspaceCreation]: CAPABILITY_SUPPORT.emulated,
  [CAPABILITIES.rootSessionCreation]: CAPABILITY_SUPPORT.unsupported,
  [CAPABILITIES.locationSessionCreation]: CAPABILITY_SUPPORT.unsupported,
  [CAPABILITIES.sessionInspection]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.sessionTopology]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.customToolRegistration]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.sessionNotificationDelivery]: CAPABILITY_SUPPORT.native,
} satisfies CapabilitySupportMap);
