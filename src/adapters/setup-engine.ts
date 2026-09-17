import {
  assertRequiredCapabilitiesSupported,
  normalizeRequiredCapabilities,
  type CapabilityId,
  type CapabilitySupportMap,
  type RequiredCapabilities,
} from "../contract/capabilities.js";
import {
  ADAPTER_DIAGNOSTIC_SEVERITY,
  reportDiagnostic,
  type DiagnosticReporter,
} from "../contract/diagnostics.js";
import { AdapterInitializationError } from "../contract/errors.js";
import {
  createAdapterHandle,
  type AdapterHandle,
  type Cleanup,
  type MaybePromise,
} from "../contract/lifecycle.js";

interface CapabilityAdapter {
  readonly capability: CapabilityId;
}

interface GenerationAdapterSetupDefinition<
  Context,
  Adapter extends CapabilityAdapter,
> {
  readonly generationLabel: string;
  readonly capabilities: CapabilitySupportMap;
  readonly capabilityAdapters: readonly Adapter[];
  readonly orderCapabilities: (
    requiredCapabilities: RequiredCapabilities,
  ) => RequiredCapabilities;
  readonly installCapability: (
    adapter: Adapter,
    context: Context,
    diagnostics?: DiagnosticReporter,
  ) => MaybePromise<Cleanup | void>;
}

interface GenerationAdapterSetupInput<Context> {
  readonly context: Context;
  readonly requiredCapabilities: RequiredCapabilities;
  readonly diagnostics?: DiagnosticReporter;
}

/**
 * Own the generation-independent setup invariants shared by OpenCode adapters.
 * Generation-specific dependency ordering and native installation stay injected
 * by each generation adapter.
 */
export function createGenerationAdapterSetup<
  Context,
  Adapter extends CapabilityAdapter,
>(
  definition: GenerationAdapterSetupDefinition<Context, Adapter>,
): (input: GenerationAdapterSetupInput<Context>) => Promise<AdapterHandle> {
  const capabilityAdapters = new Map<CapabilityId, Adapter>(
    definition.capabilityAdapters.map((adapter) => [adapter.capability, adapter]),
  );

  return async (input): Promise<AdapterHandle> => {
    const { requiredCapabilities, duplicateCapabilities } =
      normalizeRequiredCapabilities(input.requiredCapabilities);

    for (const capability of duplicateCapabilities) {
      await reportDiagnostic(input.diagnostics, {
        severity: ADAPTER_DIAGNOSTIC_SEVERITY.warning,
        code: "duplicate-required-capability",
        message: `Duplicate required capability ignored: ${capability}`,
        capability,
      });
    }

    assertRequiredCapabilitiesSupported(
      requiredCapabilities,
      definition.capabilities,
    );

    const missingCapability = requiredCapabilities.find(
      (capability) => !capabilityAdapters.has(capability),
    );
    if (missingCapability !== undefined) {
      throw new AdapterInitializationError(
        `${definition.generationLabel} capability mapping is not installed: ${missingCapability}`,
      );
    }

    const cleanups: Cleanup[] = [];
    const setupOrder = definition.orderCapabilities(requiredCapabilities);

    try {
      for (const capability of setupOrder) {
        const adapter = capabilityAdapters.get(capability);
        if (adapter === undefined) {
          throw new Error(
            `${definition.generationLabel} capability mapping is not installed: ${capability}`,
          );
        }

        const cleanup = await definition.installCapability(
          adapter,
          input.context,
          input.diagnostics,
        );
        if (cleanup !== undefined) {
          cleanups.push(cleanup);
        }
      }
    } catch (error) {
      const rollbackError = await disposeOwnedCleanups(cleanups);
      const cause =
        rollbackError === undefined ? error : { setupError: error, rollbackError };

      throw new AdapterInitializationError(
        `${definition.generationLabel} adapter setup failed`,
        { cause },
      );
    }

    return createAdapterHandle(async () => {
      const cleanupError = await disposeOwnedCleanups(cleanups);
      if (cleanupError !== undefined) {
        throw cleanupError;
      }
    });
  };
}

async function disposeOwnedCleanups(cleanups: Cleanup[]): Promise<unknown> {
  let firstError: unknown;

  while (cleanups.length > 0) {
    const cleanup = cleanups.pop();
    if (cleanup === undefined) {
      continue;
    }

    try {
      await cleanup();
    } catch (error) {
      firstError ??= error;
    }
  }

  return firstError;
}
