import type { Cleanup, MaybePromise } from "../contract/lifecycle.js";
import type { PluginRpcDefinition } from "../contract/plugin-rpc.js";

export type TuiCapability = "commands" | "selection" | "toast" | "rpc";

export interface TuiCommand {
  readonly id: string;
  readonly title: string;
  readonly group?: string;
  readonly slash: { readonly name: string; readonly aliases?: readonly string[]; readonly arguments?: true };
  readonly run: (input?: string) => MaybePromise<void>;
}

export interface TuiSelection {
  readonly title: string;
  readonly current?: string;
  readonly options: readonly {
    readonly title: string;
    readonly value: string;
    readonly description?: string;
    readonly disabled?: boolean;
  }[];
}

export interface TuiToast {
  readonly title?: string;
  readonly message: string;
  readonly variant?: "info" | "success" | "warning" | "error";
}

export interface TuiLocation {
  readonly directory: string;
  readonly workspaceID?: string;
}

export interface TuiAdapter {
  readonly version: string;
  readonly options: Readonly<Record<string, unknown>>;
  supports(capability: TuiCapability): boolean;
  /** Registration is limited to setup; the host owns physical layer removal. */
  registerCommands(commands: readonly TuiCommand[]): void;
  select(input: TuiSelection): Promise<string | undefined>;
  toast(input: TuiToast): void;
  /** Snapshot the current location before a user interaction. */
  getLocation(): TuiLocation;
  /** Optionally require the location captured before an interaction to still be current. */
  callRpc(definition: PluginRpcDefinition, method: string, input: unknown, expectedLocation?: TuiLocation): Promise<unknown>;
}

export interface TuiPluginOptions {
  readonly id: string;
  readonly requiredCapabilities: readonly TuiCapability[];
  readonly setup: (adapter: TuiAdapter) => MaybePromise<Cleanup | void>;
}

export interface TuiPluginDefinition {
  readonly id: string;
  setup(context: unknown): Promise<Cleanup>;
}
