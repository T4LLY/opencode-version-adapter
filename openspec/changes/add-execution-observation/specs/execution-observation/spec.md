## ADDED Requirements

### Requirement: Opt-in passive observation
The adapter SHALL expose detached prompt, idle, model-resolution and tool execution snapshots for the supported V2 host without changing existing hooks or awaiting observer I/O. V1 SHALL report unsupported.

#### Scenario: Observe a tool failure
- **WHEN** the native after hook reports an error
- **THEN** the observer receives session, message, call, tool, input and error fields, and Code Mode identity when present

#### Scenario: Observer failure
- **WHEN** the observer throws or snapshot creation fails
- **THEN** the native hook continues and a payload-free diagnostic is reported

### Requirement: Scope and lifecycle
The adapter SHALL expose host location scope to the binding factory and own the lifetime of its hook registrations.

#### Scenario: Partial setup failure
- **WHEN** a subsequent registration fails
- **THEN** earlier registrations are disposed and activation fails

#### Scenario: Disposal
- **WHEN** cleanup starts
- **THEN** new observer deliveries stop and all registrations are disposed
