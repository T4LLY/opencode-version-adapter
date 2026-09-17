/** Internal structural guard for generation-local OpenCode host values. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

/**
 * Unwrap the v1 SDK/raw transport response envelope without changing host
 * failure semantics. Non-envelope values pass through unchanged.
 */
export function unwrapV1ResponseData(
  value: unknown,
  failureMessage: string,
): unknown {
  if (!isRecord(value)) return value;
  if (value.error !== undefined && value.error !== null) {
    throw new Error(failureMessage, { cause: value.error });
  }
  return "data" in value ? value.data : value;
}
