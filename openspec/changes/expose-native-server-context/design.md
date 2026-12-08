# Design

Use `createOpenCodeServerPlugin<V1Context, V2Context>` with `nativeContext: true` and `createBindings`. A separate discriminated native binding context extends the existing factory context. Ordinary factory and static options retain their existing contracts and object shape. No new capability ID is introduced.

The only generation selection is the loader entrypoint. The binding factory receives the original context reference and an immutable-at-the-type-level discriminant; no SDK context wrapper is created. The public SDK types can be supplied from `@opencode-ai/plugin` (V1 `PluginInput`) and `@opencode/plugin` (V2 `Plugin.Context`), as exported by the V1.18.30 and V2.4.4 sources respectively. Type arguments describe the consumer's selected SDK baseline; they do not validate a runtime host or promise compatibility with all minor releases. OVA does not pin or install either SDK. This avoids a second independent SDK-version policy.

The native path is for generation-specific integration, not core business logic. V1 hooks still need the native loader's return shape; this change does not add a V1 hook-merging API. A consumer can keep using shared capabilities while accessing V2 native context. The required capability list remains common to both generations, so replacing a required shared capability in only one generation may require a separate integration change. Because factory execution precedes adapter-owned capability setup, consumers must handle native side effects and their rollback explicitly; OVA cannot infer ownership of native registrations.

Provenance: upstream `v1.18.30/packages/plugin/src/index.ts` and `v2.4.4/packages/plugin/src/promise/plugin.ts` / `index.ts` at https://github.com/anomalyco/opencode; no upstream implementation is copied.
