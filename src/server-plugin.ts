import type { ToolCatalog, VcsDiffReader } from "./contract/observation-readers.js";
import { createV2ToolCatalog, createV2VcsDiffReader } from "./adapters/v2/capabilities/observation-readers.js";
import type { PluginRpcController } from "./contract/plugin-rpc.js";
import { createV2PluginRpc } from "./adapters/v2/capabilities/plugin-rpc.js";
import { createAdapterHandle } from "./contract/lifecycle.js";
import type { ObservationLocation } from "./contract/execution-observation.js";
import { readObservationLocation } from "./adapters/v2/capabilities/execution-observation.js";
import type { SemanticCapabilityBindings } from "./contract/capability-bindings.js";
import {
  CAPABILITIES,
  assertRequiredCapabilitiesSupported,
  type RequiredCapabilities,
} from "./contract/capabilities.js";
import type { DiagnosticReporter } from "./contract/diagnostics.js";
import { AdapterInitializationError } from "./contract/errors.js";
import type { Cleanup, MaybePromise } from "./contract/lifecycle.js";
import type { WorkspaceCreator } from "./contract/workspace-creation.js";
import type { RootSessionCreator } from "./contract/root-session-creation.js";
import type { LocationSessionCreator } from "./contract/location-session-creation.js";
import type { SessionInspector } from "./contract/session-inspection.js";
import type { WorktreeHostOperations } from "./contract/worktree-operations.js";
import type { SessionTopology } from "./contract/session-topology.js";
import type { SessionNotificationDelivery } from "./contract/session-notification-delivery.js";
import {
  createIntegratedV1ServerPlugin,
  type V1IntegratedContext,
} from "./adapters/v1/integrated-adapter.js";
import { createV1WorkspaceCreator } from "./adapters/v1/capabilities/workspace-creation.js";
import { createV1RootSessionCreator } from "./adapters/v1/capabilities/root-session-creation.js";
import { createV1SessionInspector } from "./adapters/v1/capabilities/session-inspection.js";
import { createV1SessionTopology } from "./adapters/v1/capabilities/session-topology.js";
import { createV1SessionNotificationDelivery } from "./adapters/v1/capabilities/session-notification-delivery.js";
import { OPEN_CODE_V1_CAPABILITY_SUPPORT } from "./adapters/v1/support.js";
import { createIntegratedV2Adapter } from "./adapters/v2/integrated-adapter.js";
import { OPEN_CODE_V2_CAPABILITY_SUPPORT } from "./adapters/v2/support.js";
import { createV2ServerDefinition } from "./adapters/v2/capabilities/server-lifecycle.js";
import type { V2IntegratedContext } from "./adapters/v2/integrated-adapter.js";
import type { V2CustomToolNamespace } from "./adapters/v2/capabilities/custom-tool-registration.js";
import { createV2SessionNotificationDelivery } from "./adapters/v2/capabilities/session-notification-delivery.js";
import { createV2LocationSessionCreator } from "./adapters/v2/capabilities/location-session-creation.js";
import { createV2SessionInspector } from "./adapters/v2/capabilities/session-inspection.js";
import { createV2WorktreeHostOperations } from "./adapters/v2/capabilities/worktree-operations.js";

/**
 * Generation-independent semantic bindings accepted by the candidate server
 * entrypoint. A binding is activated only when its capability is required.
 */
export interface OpenCodeServerBindings extends SemanticCapabilityBindings {}

export interface OpenCodeServerBindingsContext {
  readonly options: unknown;
  readonly pluginRpc?: PluginRpcController;
  readonly observationLocation?: ObservationLocation;
  readonly toolCatalog?: ToolCatalog;
  readonly vcsDiff?: VcsDiffReader;
  readonly workspaceCreation?: WorkspaceCreator;
  readonly rootSessionCreation?: RootSessionCreator;
  readonly locationSessionCreation?: LocationSessionCreator;
  readonly worktreeOperations?: WorktreeHostOperations;
  readonly sessionInspection?: SessionInspector;
  readonly sessionTopology?: SessionTopology;
  readonly sessionNotificationDelivery?: SessionNotificationDelivery;
}

export type OpenCodeServerBindingsFactory = (
  context: OpenCodeServerBindingsContext,
) => MaybePromise<OpenCodeServerBindings>;

/** Exact host context, distinguished by the loader entrypoint that supplied it.
 * Consumers may supply their target SDK types; OVA does not validate them.
 */
export type OpenCodeNativeContext<V1Context = unknown, V2Context = unknown> =
  | { readonly generation: "v1"; readonly context: V1Context }
  | { readonly generation: "v2"; readonly context: V2Context };

export interface OpenCodeServerNativeBindingsContext<V1Context = unknown, V2Context = unknown>
  extends OpenCodeServerBindingsContext {
  readonly native: OpenCodeNativeContext<V1Context, V2Context>;
}

export type OpenCodeServerNativeBindingsFactory<V1Context = unknown, V2Context = unknown> = (
  context: OpenCodeServerNativeBindingsContext<V1Context, V2Context>,
) => MaybePromise<OpenCodeServerBindings>;

interface OpenCodeServerPluginBaseOptions {
  readonly id: string;
  /** Optional V2 RPC host control; does not make RPC a required capability. */
  readonly optionalPluginRpc?: boolean;
  readonly requiredCapabilities: RequiredCapabilities;
  readonly diagnostics?: DiagnosticReporter;
  /** Native v2 custom-tool namespace. Ignored by the v1 server entrypoint. */
  readonly v2ToolNamespace?: V2CustomToolNamespace;
}

export type OpenCodeServerPluginOptions<V1Context = unknown, V2Context = unknown> =
  OpenCodeServerPluginBaseOptions &
  (
    | {
        readonly nativeContext?: false;
        readonly bindings: OpenCodeServerBindings;
        readonly createBindings?: never;
      }
    | {
        readonly nativeContext?: false;
        readonly bindings?: never;
        readonly createBindings: OpenCodeServerBindingsFactory;
      }
    | {
        readonly nativeContext: true;
        readonly bindings?: never;
        readonly createBindings: OpenCodeServerNativeBindingsFactory<V1Context, V2Context>;
      }
  );

/**
 * One module shape intentionally readable by both pinned OpenCode loaders.
 *
 * OpenCode v1.18.30 selects `server()` and ignores `setup`. OpenCode v2.0.3
 * decodes `id` + `setup()` and ignores the extra `server` member. Consumers
 * default-export this value and do not select a generation themselves.
 */
export interface OpenCodeServerPluginModule {
  readonly id: string;
  readonly server: (context: unknown, options?: unknown) => Promise<unknown>;
  readonly setup: (context: unknown) => MaybePromise<Cleanup | void>;
}

export function createOpenCodeServerPlugin<V1Context = unknown, V2Context = unknown>(
  options: OpenCodeServerPluginOptions<V1Context, V2Context>,
): OpenCodeServerPluginModule {
  if (
    options.nativeContext === true &&
    (typeof options.createBindings !== "function" || options.bindings !== undefined)
  ) {
    throw new AdapterInitializationError(
      "nativeContext requires createBindings without static bindings",
    );
  }
  return {
    id: options.id,
    async server(context: unknown, hostOptions?: unknown) {
      assertRequiredCapabilitiesSupported(
        options.requiredCapabilities,
        OPEN_CODE_V1_CAPABILITY_SUPPORT,
      );
      const v1Context = context as V1IntegratedContext;
      const workspaceCreation = options.requiredCapabilities.includes(
        CAPABILITIES.workspaceCreation,
      )
        ? createV1WorkspaceCreator(v1Context)
        : undefined;
      const rootSessionCreation = options.requiredCapabilities.includes(
        CAPABILITIES.rootSessionCreation,
      )
        ? createV1RootSessionCreator(v1Context)
        : undefined;
      const sessionInspection = options.requiredCapabilities.includes(
        CAPABILITIES.sessionInspection,
      )
        ? createV1SessionInspector(v1Context)
        : undefined;
      const sessionTopology = options.requiredCapabilities.includes(
        CAPABILITIES.sessionTopology,
      )
        ? createV1SessionTopology(v1Context)
        : undefined;
      const sessionNotificationDelivery = options.requiredCapabilities.includes(
        CAPABILITIES.sessionNotificationDelivery,
      )
        ? createV1SessionNotificationDelivery(v1Context)
        : undefined;
      if (
        (workspaceCreation !== undefined ||
          rootSessionCreation !== undefined ||
          sessionInspection !== undefined ||
          sessionTopology !== undefined ||
          sessionNotificationDelivery !== undefined) &&
        options.createBindings === undefined
      ) {
        throw new AdapterInitializationError(
          "host control capabilities require createBindings so the consumer can receive their controllers",
        );
      }
      const bindings = await resolveBindings(
        options,
        { generation: "v1", context: context as V1Context },
        hostOptions,
        workspaceCreation,
        rootSessionCreation,
        undefined,
        sessionInspection,
        sessionTopology,
        sessionNotificationDelivery,
      );
      const server = createIntegratedV1ServerPlugin({
        requiredCapabilities: options.requiredCapabilities,
        bindings,
        diagnostics: options.diagnostics,
      });
      return server(v1Context);
    },
    async setup(context: unknown) {
      assertRequiredCapabilitiesSupported(
        options.requiredCapabilities,
        OPEN_CODE_V2_CAPABILITY_SUPPORT,
      );
      const v2Context = context as V2IntegratedContext;
      const locationSessionCreation = options.requiredCapabilities.includes(
        CAPABILITIES.locationSessionCreation,
      )
        ? createV2LocationSessionCreator(v2Context)
        : undefined;
      const worktreeOperations = options.requiredCapabilities.includes(
        CAPABILITIES.worktreeOperations,
      )
        ? createV2WorktreeHostOperations(v2Context)
        : undefined;
      const sessionInspection = options.requiredCapabilities.includes(
        CAPABILITIES.sessionInspection,
      )
        ? createV2SessionInspector(v2Context)
        : undefined;
      const sessionNotificationDelivery = options.requiredCapabilities.includes(
        CAPABILITIES.sessionNotificationDelivery,
      )
        ? createV2SessionNotificationDelivery(v2Context)
        : undefined;
      const toolCatalog = options.requiredCapabilities.includes(CAPABILITIES.toolCatalog)
        ? createV2ToolCatalog(context) : undefined;
      const vcsDiff = options.requiredCapabilities.includes(CAPABILITIES.vcsDiff)
        ? createV2VcsDiffReader(context) : undefined;
      if (
        (toolCatalog !== undefined ||
          vcsDiff !== undefined ||
          locationSessionCreation !== undefined ||
          worktreeOperations !== undefined ||
          sessionInspection !== undefined ||
          sessionNotificationDelivery !== undefined) &&
        options.createBindings === undefined
      ) {
        throw new AdapterInitializationError(
          "host control capabilities require createBindings so the consumer can receive their controllers",
        );
      }
      if (options.optionalPluginRpc && !options.createBindings) {
        throw new AdapterInitializationError("optionalPluginRpc requires createBindings");
      }
      const rpc = options.optionalPluginRpc ? createV2PluginRpc(context) : undefined;
      try {
        const bindings = await resolveBindings(
          options,
          { generation: "v2", context: context as V2Context },
          readV2HostOptions(context),
          undefined,
          undefined,
          locationSessionCreation,
          sessionInspection,
          undefined,
          sessionNotificationDelivery,
          worktreeOperations,
          options.requiredCapabilities.includes(CAPABILITIES.executionObservation)
            ? readObservationLocation(context) : undefined,
          rpc?.controller,
          toolCatalog,
          vcsDiff,
        );
        rpc?.seal();
        const v2 = createV2ServerDefinition<V2IntegratedContext>({
          id: options.id,
          requiredCapabilities: options.requiredCapabilities,
          diagnostics: options.diagnostics,
          adapter: createIntegratedV2Adapter(bindings, options.v2ToolNamespace),
        });
        const cleanup = await v2.setup(v2Context);
        const owner = createAdapterHandle(async () => {
          try { await cleanup?.(); } finally { await rpc?.dispose(); }
        });
        return () => owner.dispose();
      } catch (error) {
        try { await rpc?.dispose(); } catch (rollbackError) {
          throw new AggregateError([error, rollbackError], "RPC setup rollback failed");
        }
        throw error;
      }
    },
  };
}

async function resolveBindings<V1Context, V2Context>(
  options: OpenCodeServerPluginOptions<V1Context, V2Context>,
  native: OpenCodeNativeContext<V1Context, V2Context>,
  hostOptions: unknown,
  workspaceCreation?: WorkspaceCreator,
  rootSessionCreation?: RootSessionCreator,
  locationSessionCreation?: LocationSessionCreator,
  sessionInspection?: SessionInspector,
  sessionTopology?: SessionTopology,
  sessionNotificationDelivery?: SessionNotificationDelivery,
  worktreeOperations?: WorktreeHostOperations,
  observationLocation?: ObservationLocation,
  pluginRpc?: PluginRpcController,
  toolCatalog?: ToolCatalog,
  vcsDiff?: VcsDiffReader,
): Promise<OpenCodeServerBindings> {
  if (options.createBindings !== undefined) {
    const factoryContext: OpenCodeServerBindingsContext = {
      options: hostOptions,
      ...(pluginRpc === undefined ? {} : { pluginRpc }),
      ...(toolCatalog === undefined ? {} : { toolCatalog }),
      ...(vcsDiff === undefined ? {} : { vcsDiff }),
      ...(observationLocation === undefined ? {} : { observationLocation }),
      ...(workspaceCreation === undefined ? {} : { workspaceCreation }),
      ...(rootSessionCreation === undefined ? {} : { rootSessionCreation }),
      ...(locationSessionCreation === undefined
        ? {}
        : { locationSessionCreation }),
      ...(worktreeOperations === undefined ? {} : { worktreeOperations }),
      ...(sessionInspection === undefined ? {} : { sessionInspection }),
      ...(sessionTopology === undefined ? {} : { sessionTopology }),
      ...(sessionNotificationDelivery === undefined
        ? {}
        : { sessionNotificationDelivery }),
    };
    if (options.nativeContext === true) {
      return await options.createBindings({ ...factoryContext, native });
    }
    return await options.createBindings(factoryContext);
  }
  return options.bindings;
}

function readV2HostOptions(context: unknown): unknown {
  if (context === null || typeof context !== "object") {
    return undefined;
  }
  return Reflect.get(context, "options");
}
