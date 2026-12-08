## ADDED Requirements
### Requirement: Independent candidate TUI boundary
The adapter SHALL expose a separate opt-in TUI entrypoint factory and SHALL NOT infer TUI compatibility from server compatibility or claim support for an unverified runtime.

#### Scenario: Requested native operation absent
- **WHEN** a consumer requires a TUI capability that is missing or the context is not a V2 TUI context
- **THEN** initialization fails before consumer setup or command registration.

### Requirement: Native TUI command lifecycle
The adapter SHALL collect consumer-defined commands during setup and register them in a host-owned global keymap layer inside the app slot after successful setup. It SHALL preserve raw slash input and fence callbacks after disposal or failed setup.

#### Scenario: Host invokes a registered slash command
- **WHEN** an active command receives raw input from the host
- **THEN** the consumer receives that input without a model request or prompt injection by the adapter.

#### Scenario: Setup fails or plugin unloads
- **WHEN** setup fails or the host disposes the plugin
- **THEN** the adapter invalidates its callbacks, aborts owned RPC requests and releases its slot, relying on the host for keymap layer removal and dialog ownership.

### Requirement: Native selection and RPC
The adapter SHALL delegate selection and feedback to the host, and SHALL forward declared RPC calls using the current connected client and location separately from the consumer payload. The adapter SHALL permit callers to supply a captured location and SHALL reject a mismatch before dispatch.

#### Scenario: Selection is cancelled or RPC fails
- **WHEN** a dialog is cancelled or the host rejects a call
- **THEN** cancellation is distinguishable from a selected value and RPC errors propagate without fabricated success.

#### Scenario: Location changed during interaction
- **WHEN** a caller supplies a captured location and the current directory or workspaceID differs
- **THEN** the adapter rejects without dispatching the RPC.

### Requirement: No host restart or consumer state policy
The TUI adapter SHALL NOT expose reload, restart, preset persistence or admission policy.

#### Scenario: A consumer requires a restart after changing settings
- **WHEN** the consumer changes its own settings through RPC
- **THEN** restart policy remains outside the adapter and no restart or reload is triggered by OVA.
