## ADDED Requirements

### Requirement: V2 plugin permission bridge for custom tools

When the native V2 plugin context supplies permission assertion, the adapter SHALL expose the existing normalized requestPermission callback to registered custom tools. The callback MUST use the actual executing session and agent, map permission to action, patterns to resources, persistence patterns to save, and preserve metadata. It MUST await the native assertion and MUST NOT claim a fresh user interaction. If the native channel is absent the callback SHALL remain absent; unknown failures MUST propagate rather than become approval or denial.

#### Scenario: Registered tool requests permission
- **WHEN** the actual registered V2 tool executes and requests normalized permission
- **THEN** the setup-level native assertion receives the current execution identity and translated request, and tool execution waits for it

#### Scenario: Missing native channel
- **WHEN** the Host does not supply plugin permission assertion
- **THEN** the normalized execution context has no permission callback and consumers can fail closed

#### Scenario: Permission rejected
- **WHEN** the native assertion rejects permission or supplies user correction
- **THEN** rejection remains distinguishable from successful assertion and unexpected Host failure
