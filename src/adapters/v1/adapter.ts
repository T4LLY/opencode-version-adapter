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

export const OPEN_CODE_V1_GENERATION = "v1" as const;

/**
 * One OpenCode v1 mapping for one shared semantic capability.
 *
 * Detailed hook translation belongs in capability modules. This composition
 * boundary only decides which mappings participate in one setup attempt and
 * owns the resulting cleanup order.
 */
export interface V1CapabilityAdapter<Context> {
  readonly capability: CapabilityId;
  install(context: Context): MaybePromise<Cleanup | void>;
}

export interface V1AdapterDefinition<Context> {
  readonly capabilities: CapabilitySupportMap;
  readonly capabilityAdapters: readonly V1CapabilityAdapter<Context>[];
}

export interface V1AdapterSetupInput<Context> {
  readonly context: Context;
  readonly requiredCapabilities: RequiredCapabilities;
  readonly diagnostics?: DiagnosticReporter;
}

export interface V1Adapter<Context> {
  readonly generation: typeof OPEN_CODE_V1_GENERATION;
  readonly capabilities: CapabilitySupportMap;
  setup(input: V1AdapterSetupInput<Context>): Promise<AdapterHandle>;
}

/**
 * Compose OpenCode v1 capability mappings without embedding mapping details in
 * the generation adapter itself.
 */
export function createV1Adapter<Context>(
  definition: V1AdapterDefinition<Context>,
): V1Adapter<Context> {
  const setup = createGenerationAdapterSetup<
    Context,
    V1CapabilityAdapter<Context>
  >({
    generationLabel: "OpenCode v1",
    capabilities: definition.capabilities,
    capabilityAdapters: definition.capabilityAdapters,
    orderCapabilities,
    installCapability(adapter, context) {
      return adapter.install(context);
    },
  });

  return {
    generation: OPEN_CODE_V1_GENERATION,
    capabilities: definition.capabilities,
    setup,
  };
}

function orderCapabilities(required: RequiredCapabilities): RequiredCapabilities {
  return [
    ...required.filter(
      (capability) => capability !== CAPABILITIES.workspaceRegistration,
    ),
    ...required.filter(
      (capability) => capability === CAPABILITIES.workspaceRegistration,
    ),
  ];
}
