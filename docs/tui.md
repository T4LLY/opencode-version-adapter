# V2 TUI adapter (candidate)

The library subpath `@t4lly/opencode-version-adapter/tui` is independent of the server adapter. Native API feasibility was demonstrated on OpenCode 2.4.4; adapter-level runtime verification is still pending. V1 TUI support is not provided. Consumers export a separate `./tui` entrypoint from their package.

```ts
import { createOpenCodeTuiPlugin } from "@t4lly/opencode-version-adapter/tui";

export default createOpenCodeTuiPlugin({
  id: "example.tui",
  requiredCapabilities: ["commands", "selection", "toast"],
  setup(api) {
    api.registerCommands([{
      id: "example.choose",
      title: "Choose example",
      slash: { name: "example", arguments: true },
      async run(input) {
        const value = input || await api.select({
          title: "Example",
          options: [{ title: "One", value: "one" }],
        });
        if (value !== undefined && api.supports("toast")) api.toast({ message: value });
      },
    }]);
  },
});
```

Registration is limited to setup; the adapter publishes one app slot after setup, with a host-owned global keymap layer. It owns slot disposal and fences stale callbacks. Consumer work that already started must still guard its own side effects. `callRpc(definition, method, input, expectedLocation?)` uses the connected client and location at dispatch. Capture `api.getLocation()` before opening a dialog and pass it as the fourth argument to reject a changed location. Validate RPC outputs and session identity in the consumer. Unload aborts adapter-owned requests, not already dispatched remote side effects. No restart/reload API is provided. The server RPC controller normalizes synchronous and asynchronous consumer handlers to native Promises.

## Real-runtime verification (pending)

Run `npm run ci`, then `pwsh -NoProfile -File ./probes/tui-native/run.ps1 -Adapter`. The standalone probe uses the built OVA server and TUI adapters, with isolated OpenCode configuration. The server read handler deliberately returns synchronously. Run `/ova-tui-probe alpha`, `/ova-tui-probe` (select beta), `/ova-tui-probe` (Escape), `/ova-tui-probe wrong`. Expect RPC OK: alpha, RPC OK: beta, Cancelled; no RPC, FAIL: input. Exit and inspect paired logs for cleanup, absence of unexpected calls, and actual host version. Verify no model request/conversation message was produced. Restart the isolated probe and check commands are not duplicated. Record evidence before marking the OpenSpec runtime task complete.
