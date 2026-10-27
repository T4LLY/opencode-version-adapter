import { z, type ZodType } from "zod";
import { CAPABILITIES } from "../../../contract/capabilities.js";
import type {
  CustomToolArgument,
  CustomToolDefinition,
  CustomToolExecutionContext,
  CustomToolRegistration,
  CustomToolResult,
} from "../../../contract/custom-tool.js";
import { InvalidHostContextError } from "../../../contract/errors.js";
import type { V2CapabilityAdapter } from "../adapter.js";

export interface V2CustomToolContext {
  readonly sessionID: string;
  readonly messageID: string;
  readonly agent: string;
  readonly id: string;
  /** Available on v2 hosts whose Promise Tool bridge supplies a cancellation signal. */
  readonly signal?: AbortSignal;
}

export type V2CustomToolContent =
  | { readonly type: "text"; readonly text: string }
  | {
      readonly type: "file";
      readonly uri: string;
      readonly mime: string;
      readonly name?: string;
    };

export interface V2CustomToolResult {
  readonly content?: string | readonly V2CustomToolContent[];
  readonly metadata?: Readonly<Record<string, unknown>>;
}

/** Optional native namespace for v2 tools; v1 continues to use the original names. */
export interface V2CustomToolNamespace {
  readonly name: string;
  readonly description: string;
}

export interface V2ToolInfo {
  readonly name: string;
  readonly input: ZodType;
  readonly description: string;
  readonly options?: { readonly namespace: string; readonly codemode: false };
  readonly execute: (
    input: Readonly<Record<string, unknown>>,
    context: V2CustomToolContext,
  ) => Promise<V2CustomToolResult>;
}

export interface V2ToolEditor {
  namespace?(namespace: V2CustomToolNamespace): void;
  add(tool: V2ToolInfo): void;
}

export interface V2ToolTransformRegistration {
  dispose(): void | Promise<void>;
}

export interface V2CustomToolRegistrationContext {
  readonly tool?: {
    transform?(
      callback: (editor: V2ToolEditor) => void,
    ): V2ToolTransformRegistration | Promise<V2ToolTransformRegistration>;
  };
}

function argumentSchema(input: CustomToolArgument): ZodType {
  let schema: ZodType;
  switch (input.type) {
    case "string": {
      let stringSchema = z.string();
      if (input.minLength !== undefined) stringSchema = stringSchema.min(input.minLength);
      if (input.maxLength !== undefined) stringSchema = stringSchema.max(input.maxLength);
      schema = stringSchema;
      break;
    }
    case "number": {
      let numberSchema = input.integer === true ? z.number().int() : z.number();
      if (input.minimum !== undefined) numberSchema = numberSchema.min(input.minimum);
      if (input.maximum !== undefined) numberSchema = numberSchema.max(input.maximum);
      schema = numberSchema;
      break;
    }
    case "boolean":
      schema = z.boolean();
      break;
  }
  if (input.description !== undefined) schema = schema.describe(input.description);
  if (input.optional === true) schema = schema.optional();
  return schema;
}

function executionContext(context: V2CustomToolContext): CustomToolExecutionContext {
  return Object.freeze({
    sessionID: context.sessionID,
    messageID: context.messageID,
    agent: context.agent,
    ...(context.signal === undefined ? {} : { abort: context.signal }),
  });
}

function toV2Result(result: CustomToolResult): V2CustomToolResult {
  if (typeof result === "string") return Object.freeze({ content: result });

  const metadata = result.metadata === undefined ? undefined : { ...result.metadata };
  if (result.attachments === undefined || result.attachments.length === 0) {
    return Object.freeze({
      content: result.output,
      ...(metadata === undefined ? {} : { metadata }),
    });
  }

  const content: V2CustomToolContent[] = [
    { type: "text", text: result.output },
    ...result.attachments.map((attachment) => ({
      type: "file" as const,
      uri: attachment.url,
      mime: attachment.mime,
      ...(attachment.filename === undefined ? {} : { name: attachment.filename }),
    })),
  ];
  return Object.freeze({
    content: Object.freeze(content),
    ...(metadata === undefined ? {} : { metadata }),
  });
}

function toV2ToolInfo(
  name: string,
  definition: CustomToolDefinition,
  namespace?: V2CustomToolNamespace,
): V2ToolInfo {
  const args: Record<string, ZodType> = {};
  for (const [argumentName, schema] of Object.entries(definition.args)) {
    args[argumentName] = argumentSchema(schema);
  }

  return Object.freeze({
    name,
    input: z.object(args),
    description: definition.description,
    ...(namespace === undefined ? {} : { options: { namespace: namespace.name, codemode: false as const } }),
    async execute(
      input: Readonly<Record<string, unknown>>,
      context: V2CustomToolContext,
    ) {
      return toV2Result(await definition.execute(input, executionContext(context)));
    },
  });
}

/** Register shared custom tools through the v2.0.3 replayable Tool transform. */
export function createV2CustomToolRegistrationCapability(
  registration: CustomToolRegistration,
  namespace?: V2CustomToolNamespace,
): V2CapabilityAdapter<V2CustomToolRegistrationContext> {
  return {
    capability: CAPABILITIES.customToolRegistration,
    async install(context) {
      const tool = context.tool;
      if (tool === undefined || typeof tool.transform !== "function") {
        throw new InvalidHostContextError(
          "OpenCode v2 tool.transform is unavailable for custom-tool registration",
        );
      }

      const planned = Object.entries(registration).map(([name, definition]) =>
        toV2ToolInfo(name, definition, namespace),
      );
      const handle = await tool.transform((editor) => {
        if (namespace !== undefined) {
          if (typeof editor.namespace !== "function") {
            throw new InvalidHostContextError("OpenCode v2 ToolEditor.namespace is unavailable");
          }
          editor.namespace(namespace);
        }
        for (const info of planned) editor.add(info);
      });
      if (handle === undefined || typeof handle.dispose !== "function") {
        throw new InvalidHostContextError(
          "OpenCode v2 Tool transform did not return a disposable registration",
        );
      }

      return async () => {
        await handle.dispose();
      };
    },
  };
}
