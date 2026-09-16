import { CAPABILITIES } from "../../../contract/capabilities.js";
import { InvalidHostContextError } from "../../../contract/errors.js";
import type {
  RootSessionCreateRequest,
  RootSessionCreator,
  RootSessionInfo,
} from "../../../contract/root-session-creation.js";
import type { V1CapabilityAdapter } from "../adapter.js";

/** Narrow structural subset of the v1 generated SDK used for Session creation. */
export interface V1RootSessionCreationContext {
  readonly client?: {
    readonly session?: {
      create(options: {
        readonly query: { readonly workspace: string };
        readonly body: { readonly workspaceID: string };
      }): Promise<unknown>;
    };
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

function sessionCreate(context: V1RootSessionCreationContext) {
  const session = context.client?.session;
  if (!isRecord(session)) {
    throw new InvalidHostContextError(
      "OpenCode v1 root Session creation requires PluginInput.client.session",
    );
  }
  const create = Reflect.get(session, "create");
  if (typeof create !== "function") {
    throw new InvalidHostContextError(
      "OpenCode v1 SDK client does not expose session.create",
    );
  }
  return (options: {
    readonly query: { readonly workspace: string };
    readonly body: { readonly workspaceID: string };
  }) => Reflect.apply(create, session, [options]) as Promise<unknown>;
}

function responseData(value: unknown): unknown {
  if (!isRecord(value)) return value;
  if (value.error !== undefined && value.error !== null) {
    throw new Error("OpenCode v1 root Session creation failed", { cause: value.error });
  }
  return "data" in value ? value.data : value;
}

function toRootSessionInfo(value: unknown, workspaceId: string): RootSessionInfo {
  if (!isRecord(value)) {
    throw new TypeError("OpenCode v1 Session creation response is not an object");
  }
  const id = value.id;
  if (typeof id !== "string" || id.trim() === "") {
    throw new TypeError("OpenCode v1 Session creation response has invalid id");
  }
  if (value.workspaceID !== workspaceId) {
    throw new TypeError("OpenCode v1 Session creation response has unexpected workspaceID");
  }
  if (value.parentID !== undefined && value.parentID !== null) {
    throw new TypeError("OpenCode v1 root Session creation returned a child Session");
  }
  return Object.freeze({ id, workspaceId });
}

/** Build the v1 controller that starts a new root Session in one canonical Workspace. */
export function createV1RootSessionCreator(
  context: V1RootSessionCreationContext,
): RootSessionCreator {
  const create = sessionCreate(context);
  return {
    async create(input: RootSessionCreateRequest): Promise<RootSessionInfo> {
      if (typeof input.workspaceId !== "string" || input.workspaceId.trim() === "") {
        throw new TypeError("Root Session workspace id must be a non-empty string");
      }
      const response = await create({
        query: { workspace: input.workspaceId },
        body: { workspaceID: input.workspaceId },
      });
      return toRootSessionInfo(responseData(response), input.workspaceId);
    },
  };
}

/** Validate the generation-local Session API before the capability commits. */
export function createV1RootSessionCreationCapability(): V1CapabilityAdapter<V1RootSessionCreationContext> {
  return {
    capability: CAPABILITIES.rootSessionCreation,
    install(context) {
      createV1RootSessionCreator(context);
    },
  };
}
