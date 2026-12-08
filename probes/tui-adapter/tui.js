import { createOpenCodeTuiPlugin } from "../../dist/tui/index.js";
import { definition } from "./rpc.js";
import { createRecorder, describeFailure } from "../tui-native/evidence.js";
import { normalize } from "node:path";

const values = ["alpha", "beta"];
const canonical = (path) => process.platform === "win32" ? normalize(path).toLowerCase() : normalize(path);
export default createOpenCodeTuiPlugin({
  id: definition.id,
  requiredCapabilities: ["commands", "selection", "toast", "rpc"],
  setup(api) {
    const record = createRecorder("tui");
    record("adapter-setup", { version: api.version });
    let active = true, busy = false;
    const toast = (message, variant = "success") => api.toast({ title: "OVA adapter probe", message, variant });
    api.registerCommands([{
      id: "ova.adapter-tui-probe", title: "OVA adapter probe", slash: { name: "ova-tui-probe", arguments: true },
      async run(input) {
        if (!active || busy) return;
        busy = true;
        let stage = "input";
        try {
          const location = api.getLocation();
          let value = input?.trim();
          if (!value) {
            stage = "dialog";
            value = await api.select({ title: "OVA adapter probe", current: "alpha", options: values.map(value => ({ title: value, value })) });
            if (!active) return;
            if (value === undefined) { record("cancel"); toast("Cancelled; no RPC"); return; }
          }
          stage = "input";
          if (!values.includes(value)) throw new Error("Invalid input");
          stage = "rpc";
          const result = await api.callRpc(definition, "read", { value }, location);
          if (!active) return;
          stage = "response";
          if (result?.value !== value || typeof result.generation !== "string" || !result.generation || typeof result.directory !== "string" || canonical(result.directory) !== canonical(location.directory)) throw new Error("Wrong response");
          record("rpc-pass", { value, generation: result.generation });
          toast(`RPC OK: ${value}`);
        } catch (error) {
          if (!active) return;
          record("failure", { stage, ...describeFailure(error) });
          toast(`FAIL: ${stage}`, "error");
        } finally { busy = false; }
      },
    }]);
    return () => { active = false; record("cleanup"); };
  },
});
