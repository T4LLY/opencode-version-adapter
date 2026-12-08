## ADDED Requirements

### Requirement: V2 custom-tool namespaces are opt-in without altering V1 tool names

The adapter SHALL allow consumers registering shared custom tools to optionally
specify a V2-only native namespace with a name and description. When specified,
V2 SHALL register the namespace through the native Tool editor and attach it to
each tool without changing its base name, schema, execution or result contract.
The legacy `v2ToolNamespace` option SHALL retain direct exposure (`codemode: false`).
The V1 server MUST ignore that legacy V2-only option and preserve existing tool names.
Without an exposure option, both generations SHALL preserve established registrations.

The shared binding factory MAY return `customToolExposure` with an explicit boolean
`codemode` and optional native namespace for each activation. V2 SHALL forward the
boolean even without a namespace, register a supplied namespace once, and retain
base names, execution context, results and cleanup. V1 SHALL reject a request for
Code Mode before registering tools, and SHALL preserve base names for direct mode.
V2 SHALL reject simultaneous use of `customToolExposure` and legacy `v2ToolNamespace`.
This option expresses native host exposure intent, not an independent enforcement
or permission mechanism: actual model visibility remains subject to the host's
Code Mode availability, session settings and permission policy.
The adapter SHALL NOT promise collision isolation beyond the V2 host's normal
registration precedence.

#### Scenario: V2 opts into a native namespace

- **WHEN** a consumer registers a `store` tool with V2 namespace `resource`
- **THEN** the adapter registers the namespace description once through the Tool editor
- **AND** the V2 tool has base name `store` and native `options.namespace` set to `resource`
- **AND** the host exposes the effective tool name `resource_store`
- **AND** the V2 tool remains directly exposed and has unchanged execution semantics

#### Scenario: V1 ignores the V2 namespace option

- **WHEN** the same server module is loaded on V1 with a configured V2 namespace
- **THEN** the existing tool name is `store`, not `resource_store`
- **AND** the shared tool definition and execution behavior remain unchanged

#### Scenario: Namespace is omitted

- **WHEN** no V2 namespace is configured
- **THEN** existing V1 and V2 custom-tool registration behavior is unchanged

#### Scenario: V2 host has no native namespace editor

- **WHEN** a namespace is requested but the V2 Tool editor lacks `namespace()`
- **THEN** custom-tool registration fails closed rather than emulating a tool prefix

#### Scenario: Explicit direct exposure without a namespace

- **WHEN** activation bindings specify `customToolExposure` with `codemode: false` and no namespace
- **THEN** V2 registers the base name with native `options.codemode` false and no namespace option or declaration
- **AND** V1 exposes the same base name

#### Scenario: Explicit Code Mode with a namespace

- **WHEN** activation bindings specify `codemode: true` and a namespace
- **THEN** V2 declares the namespace and registers each base name with native `options.codemode` true
- **AND** actual Code Mode visibility is subject to host settings and permissions
- **AND** V1 rejects the requested mode instead of registering direct tools

#### Scenario: Conflicting exposure options

- **WHEN** V2 activation specifies both legacy `v2ToolNamespace` and `customToolExposure`
- **THEN** registration fails before installing the native transform

#### Scenario: Exposure selection is activation scoped

- **WHEN** separate activations return different `customToolExposure` bindings
- **THEN** each registration uses only its own selected exposure and tool map
- **AND** disposal releases only its own native registration
