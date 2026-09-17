import { createV1CustomToolRegistration } from "../../src/adapters/v1/capabilities/custom-tool-registration.js";
import type { CustomToolExecutionContext } from "../../src/contract/custom-tool.js";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function main(): Promise<void> {
  let observed: CustomToolExecutionContext | undefined;
  let permission: unknown;
  let metadata: unknown;
  const tools = createV1CustomToolRegistration({
    echo: {
      description: "echo",
      args: {
        command: { type: "string", minLength: 1, description: "command" },
        count: { type: "number", integer: true, minimum: 1, optional: true },
        quiet: { type: "boolean", optional: true },
      },
      async execute(args, context) {
        observed = context;
        context.updateMetadata?.({ title: "running", metadata: { command: args.command } });
        await context.requestPermission?.({
          permission: "host",
          patterns: ["*"],
          always: ["*"],
          metadata: { command: args.command },
        });
        return {
          output: String(args.command),
          metadata: { ok: true },
          attachments: [{ type: "file", mime: "text/plain", url: "file:///tmp/result.txt" }],
        };
      },
    },
  });

  const result = await tools.echo?.execute(
    { command: "hello", count: 2 },
    {
      sessionID: "session-1",
      messageID: "message-1",
      agent: "worker",
      directory: "/project",
      worktree: "/project",
      abort: new AbortController().signal,
      metadata(input) { metadata = input; },
      async ask(input) { permission = input; },
    },
  );

  assert(result !== undefined && typeof result !== "string" && result.output === "hello", "tool result must be preserved");
  assert(result !== undefined && typeof result !== "string" && result.attachments?.length === 1, "tool attachments must be preserved");
  assert(observed?.sessionID === "session-1", "session id must be preserved");
  assert(observed?.directory === "/project", "directory must be preserved");
  assert(permission !== undefined, "permission request must reach native ask");
  assert(metadata !== undefined, "metadata update must reach native metadata callback");
  assert(tools.echo?.args.command?.safeParse("").success === false, "minimum length must map to native schema");
  assert(tools.echo?.args.command?.safeParse("x").success === true, "valid strings must pass native schema");
  assert(tools.echo?.args.count?.safeParse(undefined).success === true, "optional number must accept absence");
  assert(tools.echo?.args.count?.safeParse(1.5).success === false, "integer number must reject fractions");
  assert(tools.echo?.args.quiet?.safeParse(true).success === true, "boolean must map to native schema");
}

void main();
