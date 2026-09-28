import { createV2CustomToolRegistrationCapability } from "../../src/adapters/v2/capabilities/custom-tool-registration.js";
import type {
  V2ToolEditor,
  V2ToolInfo,
} from "../../src/adapters/v2/capabilities/custom-tool-registration.js";
import type { CustomToolExecutionContext } from "../../src/contract/custom-tool.js";
import { InvalidHostContextError } from "../../src/contract/errors.js";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function main(): Promise<void> {
  let observed: CustomToolExecutionContext | undefined;
  let added: V2ToolInfo | undefined;
  let disposed = 0;

  const capability = createV2CustomToolRegistrationCapability({
    echo: {
      description: "echo",
      args: {
        command: { type: "string", minLength: 1, description: "command" },
        count: { type: "number", integer: true, minimum: 1, optional: true },
        quiet: { type: "boolean", optional: true },
      },
      async execute(args, context) {
        observed = context;
        return {
          output: String(args.command),
          metadata: { ok: true },
          attachments: [
            {
              type: "file",
              mime: "text/plain",
              url: "file:///tmp/result.txt",
              filename: "result.txt",
            },
          ],
        };
      },
    },
  });

  const cleanup = await capability.install({
    tool: {
      async transform(callback) {
        const editor: V2ToolEditor = {
          add(tool) {
            added = tool;
          },
        };
        callback(editor);
        return {
          dispose() {
            disposed += 1;
          },
        };
      },
    },
  });

  assert(added !== undefined, "v2 registration must add the shared tool through tool.transform");
  assert(added.name === "echo", "v2 tool name must be preserved");
  assert(added.input.safeParse({ command: "" }).success === false, "v2 schema must preserve string minimum length");
  assert(added.input.safeParse({ command: "hello", count: 1.5 }).success === false, "v2 schema must preserve integer constraints");
  assert(added.input.safeParse({ command: "hello", quiet: true }).success === true, "v2 schema must accept valid optional scalar arguments");

  const result = await added.execute(
    { command: "hello" },
    { sessionID: "session-1", messageID: "message-1", agent: "worker", id: "tool-call-1" },
  );
  assert(observed?.sessionID === "session-1", "v2 execution must preserve Session identity");
  assert(observed?.messageID === "message-1", "v2 execution must preserve message identity");
  assert(observed?.agent === "worker", "v2 execution must preserve agent identity");
  assert(observed?.directory === undefined, "v2 adapter must not fabricate v1-only directory context");
  assert(observed?.requestPermission === undefined, "v2 adapter must not fabricate permission assertion support");
  assert(Array.isArray(result.content), "v2 attachments must produce structured content");
  const content = result.content as ReadonlyArray<{ type: string; text?: string; uri?: string; name?: string }>;
  assert(content[0]?.type === "text" && content[0]?.text === "hello", "v2 text output must be preserved");
  assert(content[1]?.type === "file" && content[1]?.uri === "file:///tmp/result.txt", "v2 file attachment must be preserved");
  assert(content[1]?.name === "result.txt", "v2 attachment filename must be preserved");
  assert(result.metadata?.ok === true, "v2 result metadata must be preserved");

  await cleanup?.();
  assert(disposed === 1, "v2 custom-tool transform must be disposed during cleanup");

  let invalidHost = false;
  try {
    await createV2CustomToolRegistrationCapability({}).install({});
  } catch (error) {
    invalidHost = error instanceof InvalidHostContextError;
  }
  assert(invalidHost, "v2 custom-tool registration must fail closed without tool.transform");
}

void main();
