import { z } from "zod";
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
        command: { type: "string", minLength: 1, maxLength: 8, description: "command" },
        count: { type: "number", integer: true, minimum: 1, maximum: 5, optional: true },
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
  assert(added.options === undefined, "without a namespace the v2 tool options must be unchanged");
  assert(added.input.safeParse({ command: "" }).success === false, "v2 schema must preserve string minimum length");
  assert(added.input.safeParse({ command: "hello", count: 1.5 }).success === false, "v2 schema must preserve integer constraints");
  assert(added.input.safeParse({ command: "hello", quiet: true }).success === true, "v2 schema must accept valid optional scalar arguments");
  for (const value of [
    {},
    { command: "123456789" },
    { command: "hello", count: 0 },
    { command: "hello", count: 6 },
    { command: "hello", count: "2" },
    { command: "hello", quiet: "true" },
  ]) {
    assert(added.input.safeParse(value).success === false, "v2 must reject invalid scalar input: " + JSON.stringify(value));
  }
  assert(added.input.safeParse({ command: "hello", count: 5, quiet: false }).success, "v2 must accept optional scalar bounds");

  // Local materialization preflight only: actual model-facing Tool.snapshot()
  // conversion still requires a real host model request.
  const json = z.toJSONSchema(added.input) as {
    type?: string;
    properties?: Record<string, {
      type?: string;
      description?: string;
      minLength?: number;
      maxLength?: number;
      minimum?: number;
      maximum?: number;
    }>;
    required?: string[];
  };
  assert(json.type === "object", "Zod input must locally materialize as a JSON Schema object");
  assert(json.properties?.command?.type === "string", "JSON Schema must preserve string type");
  assert(json.properties?.command?.description === "command", "JSON Schema must preserve argument descriptions");
  assert(json.properties?.command?.minLength === 1 && json.properties?.command?.maxLength === 8,
    "JSON Schema must preserve string bounds");
  assert(json.properties?.count?.type === "integer", "JSON Schema must preserve integer type");
  assert(json.properties?.count?.minimum === 1 && json.properties?.count?.maximum === 5,
    "JSON Schema must preserve number bounds");
  assert(json.properties?.quiet?.type === "boolean", "JSON Schema must preserve boolean type");
  assert(JSON.stringify(json.required) === JSON.stringify(["command"]), "JSON Schema must keep optional arguments optional");

  const result = await added.execute(
    { command: "hello" },
    { sessionID: "session-1", messageID: "message-1", agent: "worker", id: "tool-call-1" },
  );
  assert(observed?.sessionID === "session-1", "v2 execution must preserve Session identity");
  assert(observed?.messageID === "message-1", "v2 execution must preserve message identity");
  assert(observed?.agent === "worker", "v2 execution must preserve agent identity");
  assert(observed?.abort === undefined, "v2.0.3 must not fabricate an unavailable cancellation signal");
  assert(observed?.directory === undefined, "v2 adapter must not fabricate v1-only directory context");
  assert(observed?.requestPermission === undefined, "v2 adapter must not fabricate permission assertion support");
  assert(Array.isArray(result.content), "v2 attachments must produce structured content");
  const content = result.content as ReadonlyArray<{ type: string; text?: string; uri?: string; name?: string }>;
  assert(content[0]?.type === "text" && content[0]?.text === "hello", "v2 text output must be preserved");
  assert(content[1]?.type === "file" && content[1]?.uri === "file:///tmp/result.txt", "v2 file attachment must be preserved");
  assert(content[1]?.name === "result.txt", "v2 attachment filename must be preserved");
  assert(result.metadata?.ok === true, "v2 result metadata must be preserved");

  const controller = new AbortController();
  await added.execute(
    { command: "signaled" },
    {
      sessionID: "session-1", messageID: "message-1", agent: "worker", id: "tool-call-2",
      signal: controller.signal,
    },
  );
  assert(Object.is(observed?.abort, controller.signal), "v2 must forward the exact host cancellation signal");
  controller.abort();
  assert(controller.signal.aborted === true, "forwarded host signal must reflect later cancellation");

  // Cancellation only informs cooperative consumers; OVA does not terminate their promises.
  let observedWhileRunning: AbortSignal | undefined;
  const waiting = createV2CustomToolRegistrationCapability({
    wait: {
      description: "wait",
      args: {},
      async execute(_args, context) {
        const signal = context.abort;
        if (signal === undefined) throw new Error("expected host signal");
        observedWhileRunning = signal;
        await new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve(), { once: true }));
        signal.throwIfAborted();
        return "unexpected";
      },
    },
  });
  let waitingTool: V2ToolInfo | undefined;
  const waitingCleanup = await waiting.install({
    tool: {
      transform(callback) {
        callback({ add(tool) { waitingTool = tool; } });
        return { dispose() {} };
      },
    },
  });
  assert(waitingTool !== undefined, "waiting tool must be registered");
  const runningController = new AbortController();
  const running = waitingTool.execute({}, {
    sessionID: "session-1", messageID: "message-1", agent: "worker", id: "tool-call-3",
    signal: runningController.signal,
  });
  assert(observedWhileRunning === runningController.signal, "in-flight consumer must receive host signal");
  runningController.abort();
  let cancelled = false;
  try { await running; } catch (error) { cancelled = error === runningController.signal.reason; }
  assert(cancelled, "cooperative consumer must observe cancellation through host signal");
  await waitingCleanup?.();

  // A namespace is opt-in and affects only v2 model-visible tool names.
  const declared: { name: string; description: string }[] = [];
  const namespacedTools: V2ToolInfo[] = [];
  let namespacedDisposals = 0;
  const namespace = { name: "resource", description: "Resource operations" };
  const namespaced = createV2CustomToolRegistrationCapability({
    store: { description: "store", args: {}, execute: () => "stored" },
    get: { description: "get", args: {}, execute: () => "value" },
  }, namespace);
  const namespacedCleanup = await namespaced.install({
    tool: {
      transform(callback) {
        callback({
          namespace(value) { declared.push(value); },
          add(value) { namespacedTools.push(value); },
        });
        return { dispose() { namespacedDisposals++; } };
      },
    },
  });
  assert(declared.length === 1 && declared[0]?.name === "resource", "v2 must declare the namespace once");
  assert(declared[0]?.description === namespace.description, "v2 must preserve namespace description");
  assert(namespacedTools.map((item) => item.name).join(",") === "store,get", "v2 must retain base tool names");
  assert(namespacedTools.every((item) => item.options?.namespace === "resource"), "v2 must assign native namespace options");
  assert(namespacedTools.every((item) => item.options?.codemode === false), "v2 namespacing must retain direct tool exposure");
  const namespacedResult = await namespacedTools[0]!.execute({}, {
    sessionID: "s", messageID: "m", agent: "worker", id: "c",
  });
  assert(namespacedResult.content === "stored", "v2 namespace must not change execution results");
  await namespacedCleanup?.();
  assert(namespacedDisposals === 1, "v2 namespace registration must be disposed");

  let missingNamespaceRejected = false;
  try {
    await namespaced.install({
      tool: {
        transform(callback) {
          callback({ add() { throw new Error("should not add tools"); } });
          return { dispose() {} };
        },
      },
    });
  } catch (error) {
    missingNamespaceRejected = error instanceof InvalidHostContextError;
  }
  assert(missingNamespaceRejected, "v2 must fail closed when native namespace API is missing");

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
