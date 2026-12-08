import { normalize } from "node:path";
import { createRecorder, describeFailure } from "./evidence.js";
import { definition } from "./rpc.js";

const choices = ["alpha", "beta"];
function sameDirectory(a, b) {
  const canonical = (value) => {
    const path = normalize(value);
    return process.platform === "win32" ? path.toLowerCase() : path;
  };
  return canonical(a) === canonical(b);
}

// The recorder is injectable only for offline fixture tests, not an adapter API.
export function setupProbe(context, record) {
  const registration = context.options?.registration ?? "app";
  let active = true;
  let busy = false;
  let abort;
  const toast = (message, variant = "success") => context.ui.toast.show({ title: "OVA native probe", message, variant });
  record("setup", { registration, version: context.app?.version ?? null });
  if (registration !== "app" && registration !== "setup") throw new Error("Invalid probe registration mode");
  const run = async (input) => {
    if (!active || busy) return;
    busy = true;
    let stage = "input";
    try {
      const text = typeof input === "string" ? input.trim() : "";
      if (input !== undefined && typeof input !== "string") throw new Error("Non-string command input");
      record("command", { input: choices.includes(text) ? text : text ? "unexpected" : "empty" });
      const location = context.location ?? context.data.location.default();
      if (typeof location?.directory !== "string" || !location.directory) throw new Error("Missing TUI location.directory");
      let value = text;
      if (!text) {
        stage = "dialog";
        value = await context.ui.dialog.select({ title: "Native TUI probe", current: "alpha", options: choices.map(value => ({ title: value, value })) });
        if (!active) return;
        if (value === undefined) {
          record("cancel");
          toast("Cancelled; no RPC");
          return;
        }
        record("selected", { valid: choices.includes(value) });
      }
      if (!choices.includes(value)) throw new Error("Unexpected probe argument");
      stage = "location";
      const current = context.location ?? context.data.location.default();
      if (!current || !sameDirectory(current.directory, location.directory) || current.workspaceID !== location.workspaceID) throw new Error("Location changed");
      stage = "rpc";
      abort = new AbortController();
      const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(10_000)]);
      const target = { directory: location.directory, ...(location.workspaceID === undefined ? {} : { workspaceID: location.workspaceID }) };
      record("rpc-call", { value, hasWorkspaceID: target.workspaceID !== undefined, hasClientRpc: typeof context.client?.rpc === "function" });
      const result = await context.client.rpc(definition).read({ value }, { location: target, signal });
      if (!active) return;
      stage = "rpc-response";
      if (result?.value !== value || typeof result.generation !== "string" || !result.generation || typeof result.directory !== "string" || !sameDirectory(result.directory, location.directory)) throw new Error("RPC response or directory mismatch");
      record("rpc-pass", { value, generation: result.generation, locationMatched: true });
      stage = "toast";
      toast(`RPC OK: ${value}`);
      record("toast-pass");
    } catch (error) {
      if (!active) return;
      record("failure", { stage, ...describeFailure(error) });
      const failure = describeFailure(error);
      toast(`FAIL: ${stage}${failure.rpcType ? ` (${failure.rpcType})` : ""}`, "error");
    } finally {
      abort = undefined;
      busy = false;
    }
  };
  const register = () => {
    if (!active) return null;
    try {
      context.keymap.layer(() => ({ mode: "global", commands: [{
        id: "ova.native-tui-probe", title: "OVA native TUI probe", palette: true,
        slash: { name: "ova-tui-probe", arguments: true }, run,
      }] }));
      record("layer-registered", { registration });
    } catch (error) {
      record("failure", { stage: "layer", providerMissing: String(error).includes("Keymap.Provider is missing") });
    }
    return null;
  };
  const disposeSlot = registration === "app" ? context.ui.slot({ append: "app", render: register }) : (register(), undefined);
  return () => {
    if (!active) return;
    active = false;
    abort?.abort();
    try { disposeSlot?.(); } finally { record("cleanup"); }
  };
}

export default {
  id: "ova-native-tui-probe",
  setup(context) {
    return setupProbe(context, createRecorder("tui"));
  },
};
