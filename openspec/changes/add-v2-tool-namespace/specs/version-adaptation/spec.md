## ADDED Requirements

### Requirement: V2 custom-tool namespaces are opt-in without altering V1 tool names

The adapter SHALL allow consumers registering shared custom tools to optionally
specify a V2-only native namespace with a name and description. When specified,
V2 SHALL register the namespace through the native Tool editor and attach it to
each tool without changing its base name, schema, execution or result contract.
Namespaced tools SHALL remain directly exposed (`codemode: false`). The V1
server MUST ignore the V2-only option and preserve existing tool names. Without
the option, both generations SHALL preserve their established registrations.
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
