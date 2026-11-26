import type { MaybePromise } from "./lifecycle.js";

/** Portable JSON-schema RPC definition; consumer owns names and payload schemas. */
export interface PluginRpcDefinition {
  readonly id: string;
  readonly methods: Readonly<Record<string, { readonly input: object; readonly output: object }>>;
  readonly events: Readonly<Record<string, { readonly schema: object }>>;
}

export type PluginRpcHandlers = Readonly<Record<string, (input: unknown) => MaybePromise<unknown>>>;

export interface PluginRpcPublisher {
  emit(name: string, data: Readonly<Record<string, unknown>>): Promise<void>;
}

export interface PluginRpcController {
  register(definition: PluginRpcDefinition, handlers: PluginRpcHandlers): Promise<PluginRpcPublisher>;
}
