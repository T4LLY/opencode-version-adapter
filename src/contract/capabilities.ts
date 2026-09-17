import { CAPABILITIES, type CapabilityId } from "./capability-id.js";
import { UnsupportedCapabilityError } from "./errors.js";

export { CAPABILITIES };
export type { CapabilityId };

export const CAPABILITY_SUPPORT = Object.freeze({
  native: "native",
  emulated: "emulated",
  unsupported: "unsupported",
} as const);

export type CapabilitySupport =
  (typeof CAPABILITY_SUPPORT)[keyof typeof CAPABILITY_SUPPORT];

/**
 * A generation must classify every capability represented by the shared contract.
 * Absence is not treated as an implicit unsupported state.
 */
export type CapabilitySupportMap = Readonly<
  Record<CapabilityId, CapabilitySupport>
>;

/** Capabilities whose absence prevents the consumer from activating safely. */
export type RequiredCapabilities = readonly CapabilityId[];

/**
 * Normalize capability requirements to their set semantics while preserving
 * the first occurrence order used by generation-specific setup ordering.
 */
export function normalizeRequiredCapabilities(
  required: RequiredCapabilities,
): {
  readonly requiredCapabilities: RequiredCapabilities;
  readonly duplicateCapabilities: readonly CapabilityId[];
} {
  const seen = new Set<CapabilityId>();
  const duplicateSet = new Set<CapabilityId>();
  const requiredCapabilities: CapabilityId[] = [];
  const duplicateCapabilities: CapabilityId[] = [];

  for (const capability of required) {
    if (!seen.has(capability)) {
      seen.add(capability);
      requiredCapabilities.push(capability);
      continue;
    }

    if (!duplicateSet.has(capability)) {
      duplicateSet.add(capability);
      duplicateCapabilities.push(capability);
    }
  }

  return { requiredCapabilities, duplicateCapabilities };
}

export function assertRequiredCapabilitiesSupported(
  required: RequiredCapabilities,
  support: CapabilitySupportMap,
): void {
  for (const capability of required) {
    if (support[capability] === CAPABILITY_SUPPORT.unsupported) {
      throw new UnsupportedCapabilityError(capability);
    }
  }
}
