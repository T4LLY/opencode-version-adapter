import type { ToolBeforeExecution } from "../../../contract/tool-execution.js";

/** Narrow structural subset of OpenCode v1.18.30's before-tool hook input. */
export interface V1ToolExecuteBeforeInput {
  readonly tool: string;
  readonly sessionID: string;
  readonly callID: string;
}

/** Native mutable hook output; intentionally not promoted to the shared contract. */
export interface V1ToolExecuteBeforeOutput {
  args: unknown;
}

export type V1ToolExecuteBeforeHook = (
  input: V1ToolExecuteBeforeInput,
  output: V1ToolExecuteBeforeOutput,
) => Promise<void>;

/**
 * Map OpenCode v1's awaited before-tool hook to the shared execution identity.
 * Mutable arguments remain generation-local.
 */
export function createV1ToolBeforeExecutionHook(
  beforeToolExecution: ToolBeforeExecution,
): V1ToolExecuteBeforeHook {
  return async (input) => {
    await beforeToolExecution({
      sessionID: input.sessionID,
      tool: input.tool,
      callID: input.callID,
    });
  };
}
