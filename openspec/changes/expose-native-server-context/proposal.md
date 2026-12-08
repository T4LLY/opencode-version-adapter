# Expose Native Server Context

## Why

agents-resource needs to register V2 tools using the host's own input/output schemas and structured result contract. The existing shared custom-tool contract cannot express these without mirroring the host API. Consumers need an incremental migration path without changing existing capability users.

## What Changes

- Add opt-in native server context access to the existing binding factory, discriminated by the loader-selected generation.
- Preserve the exact host-supplied context object; do not wrap or normalize its domains.
- Allow consumers to supply the official SDK context types for the host versions they target, without adding SDK dependencies to OVA or exposing OVA's internal host types.
- Preserve existing static and factory bindings, capability selection, loader shape, diagnostics and adapter lifecycle. Native registrations are not automatically owned by OVA.

## Impact

Additive API for opted-in consumers. No change to existing capability implementations, custom-tool output conversion, TUI, or dependent plugins. Migrating individual capabilities and verifying host-dispatched Code Mode output are subsequent work.
