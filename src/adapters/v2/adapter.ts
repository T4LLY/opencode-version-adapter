import {
  CAPABILITIES,
  type CapabilityId,
  type CapabilitySupportMap,
  type RequiredCapabilities,
} from "../../contract/capabilities.js";
import { type DiagnosticReporter } from "../../contract/diagnostics.js";
import {
  type AdapterHandle,
  type Cleanup,
  type MaybePromise,
} from "../../contract/lifecycle.js";
import { createGenerationAdapterSetup } from "../setup-engine.js";

export const OPEN_CODE_V2_GENERATION = "v2" as const;

/**
 * One OpenCode v2 mapping for one shared semantic capability.
 *
 * Detailed Promise-plugin domain translation belongs in capability modules.
 * This composition boundary only selects required mappings and owns cleanup.
 */
export interface V2CapabilityAdapter<Context> {
  readonly capability: CapabilityId;
  install(
    context: Context,
    diagnostics?: DiagnosticReporter,
  ): MaybePromise<Cleanup | void>;
}

export interface V2AdapterDefinition<Context> {
  readonly capabilities: CapabilitySupportMap;
  readonly capabilityAdapters: readonly V2CapabilityAdapter<Context>[];
}

export interface V2AdapterSetupInput<Context> {
  readonly context: Context;
  readonly requiredCapabilities: RequiredCapabilities;
  readonly diagnostics?: DiagnosticReporter;
}

export interface V2Adapter<Context> {
  readonly generation: typeof OPEN_CODE_V2_GENERATION;
  readonly capabilities: CapabilitySupportMap;
  setup(input: V2AdapterSetupInput<Context>): Promise<AdapterHandle>;
}

/**
 * Compose OpenCode v2 capability mappings without embedding domain-specific
 * translation in the generation adapter itself.
 */
export function createV2Adapter<Context>(
  definition: V2AdapterDefinition<Context>,
): V2Adapter<Context> {
  const setup = createGenerationAdapterSetup<
    Context,
    V2CapabilityAdapter<Context>
  >({
    generationLabel: "OpenCode v2",
    capabilities: definition.capabilities,
    capabilityAdapters: definition.capabilityAdapters,
    orderCapabilities,
    installCapability(adapter, context, diagnostics) {
      return adapter.install(context, diagnostics);
    },
  });

  return {
    generation: OPEN_CODE_V2_GENERATION,
    capabilities: definition.capabilities,
    setup,
  };
}

function orderCapabilities(required: RequiredCapabilities): RequiredCapabilities {
  const permissionIndex = required.indexOf(CAPABILITIES.agentPermissionRules);
  const registrationIndex = required.indexOf(CAPABILITIES.agentRegistration);
  if (
    permissionIndex < 0 ||
    registrationIndex < 0 ||
    registrationIndex < permissionIndex
  ) {
    return required;
  }

  const ordered: CapabilityId[] = [...required];
  ordered.splice(permissionIndex, 1);
  const nextRegistrationIndex = ordered.indexOf(CAPABILITIES.agentRegistration);
  ordered.splice(
    nextRegistrationIndex + 1,
    0,
    CAPABILITIES.agentPermissionRules,
  );
  return ordered;
}
