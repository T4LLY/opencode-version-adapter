import {
  ADAPTER_ERROR_CATEGORY,
  AdapterInitializationError,
  CAPABILITIES,
  CAPABILITY_SUPPORT,
  InvalidHostContextError,
  assertRequiredCapabilitiesSupported,
  type CapabilitySupportMap,
} from "../../src/index.js";
import { runCapabilityConformanceSuite } from "./capability-conformance.js";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

// Synthetic target exercises every support state without claiming a generation mapping.
const support = {
  [CAPABILITIES.serverLifecycle]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.hostEventDelivery]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.toolCatalog]: CAPABILITY_SUPPORT.unsupported,
  [CAPABILITIES.vcsDiff]: CAPABILITY_SUPPORT.unsupported,
  [CAPABILITIES.executionObservation]: CAPABILITY_SUPPORT.unsupported,
  [CAPABILITIES.modelRequestGate]: CAPABILITY_SUPPORT.emulated,
  [CAPABILITIES.sessionAgentModelObservation]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.toolBeforeExecution]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.successfulToolCompletion]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.agentRegistration]: CAPABILITY_SUPPORT.native,
  [CAPABILITIES.agentPermissionRules]: CAPABILITY_SUPPORT.emulated,
  [CAPABILITIES.subagentDepth]: CAPABILITY_SUPPORT.unsupported,
  [CAPABILITIES.workspaceRegistration]: CAPABILITY_SUPPORT.unsupported,
  [CAPABILITIES.worktreeRegistration]: CAPABILITY_SUPPORT.unsupported,
  [CAPABILITIES.worktreeOperations]: CAPABILITY_SUPPORT.unsupported,
  [CAPABILITIES.workspaceCreation]: CAPABILITY_SUPPORT.unsupported,
  [CAPABILITIES.rootSessionCreation]: CAPABILITY_SUPPORT.unsupported,
  [CAPABILITIES.locationSessionCreation]: CAPABILITY_SUPPORT.unsupported,
  [CAPABILITIES.sessionInspection]: CAPABILITY_SUPPORT.unsupported,
  [CAPABILITIES.sessionTopology]: CAPABILITY_SUPPORT.unsupported,
  [CAPABILITIES.customToolRegistration]: CAPABILITY_SUPPORT.unsupported,
  [CAPABILITIES.sessionNotificationDelivery]: CAPABILITY_SUPPORT.unsupported,
} satisfies CapabilitySupportMap;

runCapabilityConformanceSuite({
  support,
  assertRequired(required) {
    assertRequiredCapabilitiesSupported(required, support);
  },
});

const cause = new Error("native setup failed");
const initialization = new AdapterInitializationError("adapter setup failed", {
  cause,
});
assert(
  initialization.category === ADAPTER_ERROR_CATEGORY.initializationFailure,
  "initialization errors must expose the initialization-failure category",
);
assert(
  initialization.cause === cause,
  "initialization error must preserve a native diagnostic cause",
);

const invalidHost = new InvalidHostContextError("host context is not recognized");
assert(
  invalidHost.category === ADAPTER_ERROR_CATEGORY.invalidHostContext,
  "invalid host errors must expose the invalid-host-context category",
);
