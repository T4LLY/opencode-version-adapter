## ADDED Requirements

### Requirement: Opted-in server integration can access the native context

The public dual-generation server factory MUST offer an explicit opt-in to receive the native host context in its per-activation binding factory. This is a generation-specific integration escape hatch, not a shared capability. It MUST preserve existing public capability and binding contracts for consumers that do not opt in.

#### Scenario: Consumer opts into native context access

- **WHEN** a consumer supplies `nativeContext: true` and a binding factory
- **THEN** the binding factory receives `native` with `generation` set to `v1` for the `server` entrypoint or `v2` for the `setup` entrypoint
- **AND** `native.context` is the exact object supplied by that host activation, including its original methods, identity and receiver semantics
- **AND** the adapter does not inspect, copy, freeze, normalize or proxy that object as part of native access
- **AND** existing `options` and required capability controllers remain available unchanged
- **AND** the binding factory is awaited and required capability preflight remains in effect.

#### Scenario: Consumer uses official context types

- **WHEN** an opted-in consumer supplies its targeted V1 and V2 SDK context types to the public factory
- **THEN** narrowing on `native.generation` exposes the matching SDK type without merging the two types or using OVA's internal host shapes
- **AND** omitted type arguments default to `unknown` rather than an invented host contract
- **AND** OVA does not import or load either SDK for native context access
- **AND** the consumer is responsible for matching SDK types to actual supported host versions.

#### Scenario: Consumer does not opt in

- **WHEN** a consumer uses static bindings or the existing binding factory without native opt-in
- **THEN** its accepted options, binding factory context shape, capability behavior and disposal behavior remain unchanged
- **AND** native context is not attached to the ordinary binding factory context.

#### Scenario: Consumer supplies invalid native opt-in configuration

- **WHEN** `nativeContext: true` is supplied without a binding factory or with static bindings
- **THEN** the configuration is rejected instead of silently ignoring native access.

#### Scenario: Consumer invokes native APIs directly

- **WHEN** a consumer performs a native registration or operation using the supplied context
- **THEN** native API semantics, compatibility checks, errors and ownership remain with the consumer and host
- **AND** OVA does not automatically register, unregister, retry, wrap or rollback consumer-native operations
- **AND** the consumer must avoid duplicate native and shared-capability registration, and arrange cleanup or rollback for resources it owns
- **AND** adapter-owned capability setup and disposal retain their existing contract.
