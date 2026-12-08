import type { MaybePromise } from "./lifecycle.js";

interface CustomToolArgumentBase {
  readonly description?: string;
  readonly optional?: boolean;
}

export interface CustomToolStringArgument extends CustomToolArgumentBase {
  readonly type: "string";
  readonly minLength?: number;
  readonly maxLength?: number;
}

export interface CustomToolNumberArgument extends CustomToolArgumentBase {
  readonly type: "number";
  readonly minimum?: number;
  readonly maximum?: number;
  readonly integer?: boolean;
}

export interface CustomToolBooleanArgument extends CustomToolArgumentBase {
  readonly type: "boolean";
}

/** Generation-independent scalar argument subset shared by supported tool adapters. */
export type CustomToolArgument =
  | CustomToolStringArgument
  | CustomToolNumberArgument
  | CustomToolBooleanArgument;

export type CustomToolArguments = Readonly<Record<string, CustomToolArgument>>;

/** Generation-independent OpenCode permission request available to custom tools. */
export interface CustomToolPermissionRequest {
  readonly permission: string;
  readonly patterns: readonly string[];
  readonly always: readonly string[];
  readonly metadata: Readonly<Record<string, unknown>>;
}

export interface CustomToolMetadataUpdate {
  readonly title?: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface CustomToolAttachment {
  readonly type: "file";
  readonly mime: string;
  readonly url: string;
  readonly filename?: string;
}

/** OpenCode execution context normalized before consumer custom-tool code runs. */
export interface CustomToolExecutionContext {
  readonly sessionID: string;
  readonly messageID?: string;
  readonly agent?: string;
  readonly directory?: string;
  readonly worktree?: string;
  readonly abort?: AbortSignal;
  updateMetadata?(update: CustomToolMetadataUpdate): void;
  requestPermission?(request: CustomToolPermissionRequest): Promise<void>;
}

export type CustomToolResult =
  | string
  | {
      readonly title?: string;
      readonly output: string;
      readonly metadata?: Readonly<Record<string, unknown>>;
      readonly attachments?: readonly CustomToolAttachment[];
    };

/** Per-activation native exposure intent. V1 rejects Code Mode requests. */
export interface CustomToolExposure {
  readonly codemode: boolean;
  readonly namespace?: { readonly name: string; readonly description: string };
}

export interface CustomToolDefinition {
  /** Reject unknown input keys before invoking consumer code (opt-in). */
  readonly strictArguments?: boolean;
  readonly description: string;
  readonly args: CustomToolArguments;
  execute(
    args: Readonly<Record<string, unknown>>,
    context: CustomToolExecutionContext,
  ): MaybePromise<CustomToolResult>;
}

/** Named custom tools registered for one OpenCode server activation. */
export type CustomToolRegistration = Readonly<Record<string, CustomToolDefinition>>;
