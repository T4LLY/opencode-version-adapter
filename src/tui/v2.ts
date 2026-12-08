import type { TuiAdapter, TuiCapability, TuiCommand, TuiLocation, TuiSelection, TuiToast } from "./contract.js";
import type { PluginRpcDefinition } from "../contract/plugin-rpc.js";

// Structural subset exercised by the native OpenCode 2.4.4 probe. No server dependency.
interface HostCommand extends Omit<TuiCommand, "slash"> {
  readonly palette: true;
  readonly slash: { readonly name: string; readonly aliases?: string[]; readonly arguments?: true };
}
interface HostContext {
  readonly app?: { readonly version?: string };
  readonly options?: Readonly<Record<string, unknown>>;
  readonly location?: unknown;
  readonly data?: { readonly location?: { default(): unknown } };
  readonly keymap?: { layer(factory: () => { mode: "global"; commands: readonly HostCommand[] }): void };
  readonly ui?: {
    slot?(input: { append: "app"; render(): null }): () => void;
    readonly dialog?: { select(input: TuiSelection): Promise<string | undefined> };
    readonly toast?: { show(input: TuiToast): void };
  };
  readonly client?: { rpc(definition: PluginRpcDefinition): Record<string, unknown> };
}

function readLocation(host: HostContext): TuiLocation {
  const value = host.location ?? host.data?.location?.default();
  if (!value || typeof value !== "object") throw new Error("TUI RPC location unavailable");
  const { directory, workspaceID } = value as Partial<TuiLocation>;
  if (typeof directory !== "string" || !directory || (workspaceID !== undefined && typeof workspaceID !== "string")) {
    throw new Error("Invalid TUI RPC location");
  }
  return { directory, ...(workspaceID === undefined ? {} : { workspaceID }) };
}

export function createV2TuiAdapter(value: unknown, required: readonly TuiCapability[]) {
  if (value === null || typeof value !== "object") throw new Error("V2 TUI context required");
  const host = value as HostContext;
  const version = host.app?.version;
  if (typeof version !== "string" || !/^2\./.test(version) || !host.ui) throw new Error("V2 TUI context required");
  const supports = (capability: TuiCapability): boolean => {
    switch (capability) {
      case "commands": return typeof host.keymap?.layer === "function" && typeof host.ui?.slot === "function";
      case "selection": return typeof host.ui?.dialog?.select === "function";
      case "toast": return typeof host.ui?.toast?.show === "function";
      case "rpc": return typeof host.client?.rpc === "function" &&
        (host.location != null || typeof host.data?.location?.default === "function");
      default: return false;
    }
  };
  for (const capability of required) {
    if (!supports(capability)) throw new Error(`Unsupported V2 TUI capability: ${capability}`);
  }
  let active = true;
  let sealed = false;
  let disposeSlot: (() => void) | undefined;
  const abort = new AbortController();
  const ids = new Set<string>();
  const names = new Set<string>();
  const commands: HostCommand[] = [];
  function requireCapability(capability: TuiCapability) {
    if (!active) throw new Error("TUI adapter disposed");
    if (!supports(capability)) throw new Error(`Unsupported V2 TUI capability: ${capability}`);
  }
  const adapter: TuiAdapter = {
    version,
    options: host.options ?? {},
    supports: (capability) => active && supports(capability),
    registerCommands(input) {
      requireCapability("commands");
      if (sealed) throw new Error("TUI command registration is limited to setup");
      const nextIds = new Set(ids);
      const nextNames = new Set(names);
      const mapped: HostCommand[] = input.map((command) => {
        if (!command.id.trim() || !command.title.trim() || nextIds.has(command.id)) throw new Error(`Invalid or duplicate TUI command ID: ${command.id}`);
        nextIds.add(command.id);
        for (const name of [command.slash.name, ...(command.slash.aliases ?? [])]) {
          if (!name || /[\s/]/.test(name) || nextNames.has(name)) throw new Error(`Invalid or duplicate slash name: ${name}`);
          nextNames.add(name);
        }
        const run = command.run;
        return {
          ...command,
          palette: true,
          slash: { ...command.slash, aliases: command.slash.aliases ? [...command.slash.aliases] : undefined },
          async run(input) { if (active) await run(input); },
        };
      });
      for (const id of nextIds) ids.add(id);
      for (const name of nextNames) names.add(name);
      commands.push(...mapped);
    },
    async select(input) {
      requireCapability("selection");
      const selected = await host.ui!.dialog!.select(input);
      return active ? selected : undefined;
    },
    toast(input) {
      requireCapability("toast");
      host.ui!.toast!.show(input);
    },
    getLocation() {
      requireCapability("rpc");
      return readLocation(host);
    },
    async callRpc(definition, method, input, expectedLocation) {
      requireCapability("rpc");
      if (method === "events" || !Object.hasOwn(definition.methods, method)) throw new Error(`Undeclared RPC method: ${method}`);
      const location = readLocation(host);
      if (expectedLocation && (expectedLocation.directory !== location.directory || expectedLocation.workspaceID !== location.workspaceID)) {
        throw new Error("TUI RPC location changed");
      }
      const rpc = host.client!.rpc(definition);
      const call = rpc[method];
      if (typeof call !== "function") throw new Error(`Native RPC method unavailable: ${method}`);
      const result: unknown = await Reflect.apply(call, rpc, [input, { location, signal: abort.signal }]);
      if (!active) throw new Error("TUI adapter disposed");
      return result;
    },
  };
  return {
    adapter,
    seal() {
      sealed = true;
      if (!commands.length) return;
      // Register in the mounted app provider, never from setup. The host owns
      // the keymap layer's mount/unmount lifecycle; the adapter owns the slot.
      disposeSlot = host.ui!.slot!({ append: "app", render() {
        if (active) host.keymap!.layer(() => ({ mode: "global", commands: active ? commands : [] }));
        return null;
      } });
    },
    dispose() {
      if (!active) return;
      active = false;
      sealed = true;
      abort.abort();
      disposeSlot?.();
    },
  };
}
