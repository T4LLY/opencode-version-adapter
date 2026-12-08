import { z, type ZodType } from "zod";
import type {
  CustomToolArgument,
  CustomToolDefinition,
  CustomToolExecutionContext,
  CustomToolMetadataUpdate,
  CustomToolPermissionRequest,
  CustomToolRegistration,
  CustomToolResult,
} from "../../../contract/custom-tool.js";

export interface V1ToolContext {
  readonly sessionID: string;
  readonly messageID: string;
  readonly agent: string;
  readonly directory: string;
  readonly worktree: string;
  readonly abort: AbortSignal;
  metadata(input: {
    readonly title?: string;
    readonly metadata?: Record<string, unknown>;
  }): void;
  ask(input: {
    readonly permission: string;
    readonly patterns: string[];
    readonly always: string[];
    readonly metadata: Record<string, unknown>;
  }): Promise<void>;
}

export interface V1ToolDefinition {
  readonly description: string;
  readonly args: Readonly<Record<string, ZodType>>;
  execute(
    args: Readonly<Record<string, unknown>>,
    context: V1ToolContext,
  ): Promise<CustomToolResult>;
}

export type V1ToolRegistration = Readonly<Record<string, V1ToolDefinition>>;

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

function executionContext(context: V1ToolContext): CustomToolExecutionContext {
  return Object.freeze({
    sessionID: context.sessionID,
    messageID: context.messageID,
    agent: context.agent,
    directory: context.directory,
    worktree: context.worktree,
    abort: context.abort,
    updateMetadata(update: CustomToolMetadataUpdate) {
      context.metadata({
        ...(update.title === undefined ? {} : { title: update.title }),
        ...(update.metadata === undefined ? {} : { metadata: { ...update.metadata } }),
      });
    },
    async requestPermission(request: CustomToolPermissionRequest) {
      await context.ask({
        permission: request.permission,
        patterns: [...request.patterns],
        always: [...request.always],
        metadata: { ...request.metadata },
      });
    },
  });
}

function toV1ToolDefinition(definition: CustomToolDefinition): V1ToolDefinition {
  const args: Record<string, ZodType> = {};
  for (const [name, schema] of Object.entries(definition.args)) {
    args[name] = argumentSchema(schema);
  }

  const strictInput = definition.strictArguments === true ? z.strictObject(args) : undefined;
  return Object.freeze({
    description: definition.description,
    args: Object.freeze(args),
    async execute(input: Readonly<Record<string, unknown>>, context: V1ToolContext) {
      return definition.execute(strictInput?.parse(input) ?? input, executionContext(context));
    },
  });
}

/** Map generation-independent custom tools into the v1 native tool hook map. */
export function createV1CustomToolRegistration(
  registration: CustomToolRegistration,
): V1ToolRegistration {
  return Object.freeze(
    Object.fromEntries(
      Object.entries(registration).map(([name, definition]) => [
        name,
        toV1ToolDefinition(definition),
      ]),
    ),
  );
}
