## ADDED Requirements

### Requirement: V2 Worktree host operations are separate from strategy registration

The adapter SHALL offer `worktree-operations` as a native V2-only, opt-in host controller for the official project-scoped Worktree `create`, `list`, `refresh`, and `remove` operations. It MUST NOT be implied by `worktree-registration` and MUST NOT implement Workspace lifecycle policy. The V1 adapter SHALL classify it as unsupported.

#### Scenario: Consumer creates a Worktree through OpenCode

- **WHEN** a V2 consumer requests a host Worktree creation with an explicit project ID and optional `from`, name, branch or destination
- **THEN** the controller calls the native host creation operation with those parameters
- **AND** it returns the host-confirmed directory without claiming Demand ownership or WASIX adoption

#### Scenario: Consumer verifies recorded host ownership

- **WHEN** the consumer lists the project's saved Worktree inventory
- **THEN** each returned entry preserves the directory and recorded strategy ID
- **AND** the controller does not substitute filesystem scanning or assume listed entries are mounted

#### Scenario: Consumer refreshes or removes

- **WHEN** a consumer refreshes the host inventory or removes a Worktree
- **THEN** the request reaches the host using an explicit project ID
- **AND** removal requires an explicit boolean `force`
- **AND** native host failures are not converted into successful cleanup

#### Scenario: Unsupported or incomplete host

- **WHEN** V1 requires Worktree host operations, or V2 lacks one of their four methods
- **THEN** setup fails before consumer binding construction or host mutation
- **AND** no Git fallback or backend-specific implementation is fabricated
