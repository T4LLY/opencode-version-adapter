## ADDED Requirements

### Requirement: External startup preflight shall fail closed before OpenCode Host execution

OVA SHALL provide an explicit, opt-in external startup admission operation that
executes entirely before the Host process is launched. It MUST NOT claim that
plugin setup, running Host Worktree APIs or the saved Worktree inventory alone
establish physical Writer readiness.

#### Scenario: Strict mode has unknown interrupted Sessions

- **WHEN** offline inspection cannot prove that the Host is stopped, alone, and has no interrupted Sessions
- **THEN** the operation refuses Host launch before mutating Demand Workspaces
- **AND** no automatic resume suppression is claimed

#### Scenario: Restoration completes and inventories agree

- **WHEN** the stopped Host has no interrupted Sessions, and Demand restores all tracked Worktrees
- **AND** trusted offline readers confirm matching native Host strategy records and staged ACTIVE WASIX metadata
- **THEN** the launcher MAY start the Host while retaining its exclusive startup guard
- **AND** post-start WASIX reconciliation remains required for Session admission

#### Scenario: One inventory record is missing or inconsistent

- **WHEN** a persisted Worktree differs from Demand or a WASIX isolate is inactive
- **THEN** the launcher refuses to start OpenCode
- **AND** it MUST NOT automatically create, adopt, delete or refresh the divergent record

### Requirement: Explicit recovery-only and interrupted Session opt-in modes

OVA SHALL distinguish a no-launch restoration operation from explicit user
acceptance of a known interrupted Session auto-resume risk.

#### Scenario: Operator chooses restoration without Host launch

- **WHEN** `restore-only` is invoked on a stopped Host with an exclusive startup guard
- **THEN** Demand restoration MAY run even when Session status is unknown
- **AND** the operation MUST NOT launch OpenCode or report Host Ready

#### Scenario: Operator knowingly permits auto-resume

- **WHEN** `allow-resume` is explicitly selected and interrupted Sessions are known present
- **THEN** startup still requires successful Demand restore and offline Host/WASIX inventory verification
- **AND** unknown Session status continues to block startup

### Requirement: Preflight launcher shall not silently use a shell or bypass verification

The CLI SHALL require a trusted, absolute composition module path and an
explicit mode. It SHALL invoke the Host executable only after preflight.

#### Scenario: Host preflight or composition fails

- **WHEN** a mandatory inspection, restoration or inventory read fails
- **THEN** the CLI exits nonzero without invoking the Host command

#### Scenario: Host process exits

- **WHEN** the Host executable exits after admission
- **THEN** the CLI propagates its exit status and does not treat failed startup as success

### Requirement: OpenCode V2 saved Host evidence shall be inspected read-only

OVA SHALL expose a narrowly scoped, read-only OpenCode V2 SQLite reader for
interrupted Session evidence and persisted project Worktree inventory. The
reader SHALL NOT start OpenCode, create or migrate the database, or infer a
missing record to mean safe startup. A stopped Host and exclusive launch guard
remain mandatory external prerequisites.

#### Scenario: Interrupted root Session in another project

- **WHEN** any project has a root `session_v2` entry with non-null `time_suspended`
- **THEN** the reader reports interrupted Sessions as present globally
- **AND** strict startup denies launching OpenCode

#### Scenario: Missing or changed Session schema

- **WHEN** the saved Session schema lacks the required suspension evidence
- **THEN** the reader reports `unknown`, not `none`
- **AND** startup modes capable of launching the Host reject unknown status

#### Scenario: Persisted Worktree owner or project differs

- **WHEN** the persisted project source, Worktree strategy, or saved inventory
  cannot be validated, or simultaneous legacy/current records conflict
- **THEN** offline verification fails before Host launch
- **AND** no DB row is updated or invented by OVA

#### Scenario: Node runtime lacks the optional SQLite module

- **WHEN** the supported Node runtime does not supply `node:sqlite`
- **THEN** importing ordinary OVA APIs still works
- **AND** invoking the offline SQLite reader fails closed
