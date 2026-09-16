import { CAPABILITIES } from "../../../contract/capabilities.js";
import { InvalidHostContextError } from "../../../contract/errors.js";
import type {
  WorkspaceCreateRequest,
  WorkspaceCreator,
} from "../../../contract/workspace-creation.js";
import type { WorkspaceInfo } from "../../../contract/workspace-registration.js";
import type { V1CapabilityAdapter } from "../adapter.js";

/** Narrow structural subset required from the v1 generated SDK client. */
export interface V1WorkspaceCreationContext {
  readonly client?: {
    readonly _client?: unknown;
  };
}

interface V1RawClient {
  post(options: {
    readonly url: string;
    readonly body: unknown;
    readonly headers: Readonly<Record<string, string>>;
  }): Promise<unknown>;
  delete(options: {
    readonly url: string;
    readonly headers: Readonly<Record<string, string>>;
  }): Promise<unknown>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

function rawClient(context: V1WorkspaceCreationContext): V1RawClient {
  if (!isRecord(context.client)) {
    throw new InvalidHostContextError(
      "OpenCode v1 workspace creation requires PluginInput.client",
    );
  }

  const raw = Reflect.get(context.client, "_client");
  if (!isRecord(raw)) {
    throw new InvalidHostContextError(
      "OpenCode v1 workspace creation requires the SDK transport client",
    );
  }

  const post = Reflect.get(raw, "post");
  if (typeof post !== "function") {
    throw new InvalidHostContextError(
      "OpenCode v1 SDK transport does not expose POST",
    );
  }
  const remove = Reflect.get(raw, "delete");
  if (typeof remove !== "function") {
    throw new InvalidHostContextError(
      "OpenCode v1 SDK transport does not expose DELETE",
    );
  }

  return {
    post(options) {
      return Reflect.apply(post, raw, [options]) as Promise<unknown>;
    },
    delete(options) {
      return Reflect.apply(remove, raw, [options]) as Promise<unknown>;
    },
  };
}

function requiredString(
  record: Record<string, unknown>,
  field: "id" | "type" | "name" | "projectID",
): string {
  const value = record[field];
  if (typeof value !== "string" || value.trim() === "") {
    throw new TypeError(`OpenCode v1 workspace response has invalid ${field}`);
  }
  return value;
}

function nullableString(
  record: Record<string, unknown>,
  field: "branch" | "directory",
): string | null {
  const value = record[field];
  if (value === null || typeof value === "string") return value;
  throw new TypeError(`OpenCode v1 workspace response has invalid ${field}`);
}

function toWorkspaceInfo(value: unknown): WorkspaceInfo {
  if (!isRecord(value)) {
    throw new TypeError("OpenCode v1 workspace response is not an object");
  }

  return Object.freeze({
    id: requiredString(value, "id"),
    type: requiredString(value, "type"),
    name: requiredString(value, "name"),
    branch: nullableString(value, "branch"),
    directory: nullableString(value, "directory"),
    extra: value.extra ?? null,
    projectID: requiredString(value, "projectID"),
  });
}

function responseData(
  value: unknown,
  operation: "creation" | "removal",
): unknown {
  if (!isRecord(value)) return value;
  if (value.error !== undefined && value.error !== null) {
    throw new Error(`OpenCode v1 workspace ${operation} failed`, {
      cause: value.error,
    });
  }
  return "data" in value ? value.data : value;
}

function createWorkspaceId(): string {
  return `wrk_${globalThis.crypto.randomUUID()}`;
}

async function removeWorkspace(
  transport: V1RawClient,
  workspaceId: string,
): Promise<void> {
  const response = await transport.delete({
    url: `/experimental/workspace/${encodeURIComponent(workspaceId)}`,
    headers: {},
  });
  responseData(response, "removal");
}

/**
 * Build the v1 canonical Workspace host controller.
 *
 * v1.18.30 exposes the control-plane routes but its generated SDK surface does
 * not provide Workspace lifecycle methods. The adapter therefore reuses the
 * SDK's own configured transport so authentication, directory routing, and
 * in-process server fetch behavior remain identical to generated SDK calls.
 */
export function createV1WorkspaceCreator(
  context: V1WorkspaceCreationContext,
): WorkspaceCreator {
  const transport = rawClient(context);

  return {
    async create(input: WorkspaceCreateRequest): Promise<WorkspaceInfo> {
      if (typeof input.type !== "string" || input.type.trim() === "") {
        throw new TypeError("Workspace create type must be a non-empty string");
      }

      const workspaceId = createWorkspaceId();
      try {
        const response = await transport.post({
          url: "/experimental/workspace",
          body: {
            id: workspaceId,
            type: input.type,
            branch: input.branch ?? null,
            ...(input.extra === undefined ? {} : { extra: input.extra }),
          },
          headers: { "Content-Type": "application/json" },
        });

        return toWorkspaceInfo(responseData(response, "creation"));
      } catch (createError) {
        try {
          await removeWorkspace(transport, workspaceId);
        } catch (rollbackError) {
          throw new AggregateError(
            [createError, rollbackError],
            "OpenCode v1 workspace creation failed and host rollback also failed",
            { cause: createError },
          );
        }
        throw createError;
      }
    },

    async remove(workspaceId: string): Promise<void> {
      if (typeof workspaceId !== "string" || workspaceId.trim() === "") {
        throw new TypeError("Workspace remove id must be a non-empty string");
      }
      await removeWorkspace(transport, workspaceId);
    },
  };
}

/** Validate the generation-local transport before the capability commits. */
export function createV1WorkspaceCreationCapability(): V1CapabilityAdapter<V1WorkspaceCreationContext> {
  return {
    capability: CAPABILITIES.workspaceCreation,
    install(context) {
      createV1WorkspaceCreator(context);
    },
  };
}
