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

### Requirement: Durable WASIX state and Demand strategy shall compose with stopped-Host evidence

OVA SHALL expose a trusted opt-in composition that invokes the actual supplied
Demand persistent Worktree strategy `prepare()` and reads WASIX's versioned
durable isolation records, as well as OpenCode V2's saved Worktree and global
interrupted Session evidence. The caller SHALL retain responsibility for
exclusive startup coordination and proving the Host is stopped. WASIX memory
state or a fabricated empty store MUST NOT replace persisted evidence.

#### Scenario: All three authorities agree

- **WHEN** the stopped Host is exclusively owned, Sessions are safe to start, and Demand prepares checkpointed Writers
- **AND** the Host strategy inventory and WASIX durable staged ACTIVE records agree
- **THEN** the preflight MAY launch the Host through the existing gate
- **AND** live WASIX Session admission reconciliation is still required

#### Scenario: WASIX state is missing or malformed

- **WHEN** the durable metadata file is absent, symlinked, has an unknown schema, or contains conflicting Worktree identities
- **THEN** the preflight SHALL refuse launch without repairing or auto-adopting it

#### Scenario: Host is running or interruption evidence is unsafe

- **WHEN** the trusted stopped-Host inspector rejects the state or the OpenCode V2 reader reports interrupted Sessions
- **THEN** strict mode SHALL block before invoking Demand's prepare operation


### Requirement: Cooperating external launchers shall use an explicitly initialized OS-backed gate

OVA SHALL offer an opt-in local SQLite sidecar that serializes cooperating
preflight launchers with an exclusive OS-backed transaction held until the
Host child exits. Gate creation SHALL be explicit; startup MUST NOT create,
replace or repair a missing or invalid gate. The gate SHALL NOT be presented
as proof that independently launched OpenCode processes cannot bypass it.

#### Scenario: Another launcher already owns the gate

- **WHEN** a second cooperating launcher attempts startup while the first owns the gate
- **THEN** the second SHALL refuse launch before invoking Demand restore or Host
- **AND** the first SHALL retain ownership until its child Host exits

#### Scenario: Launcher crashes or the gate is invalid

- **WHEN** an owner process terminates unexpectedly
- **THEN** the OS-backed lock SHALL become available to the next cooperating launcher
- **AND** when the gate is absent, corrupt or symlinked, preflight SHALL refuse launch without implicit repair

#### Scenario: CLI adds the gate to a trusted composition

- **WHEN** `--lock-db` identifies a valid, initialized gate
- **THEN** the CLI SHALL hold it for the full preflight and Host lifetime
- **AND** the composition's existing exclusive callback and stopped-Host inspection remain mandatory


### Requirement: Detached OpenCode launch shall not claim prepared Writer leases

The preflight CLI SHALL NOT treat a Demand Writer restored in the launcher
process as accessible or owned by an externally spawned OpenCode process.
Until an explicitly verified Writer handoff protocol exists, a detached
Host launch SHALL be refused when restoration yields one or more persistent
Worktrees. This restriction does not replace separate Session admission
barriers or permission to run an embedded same-process integration.

#### Scenario: A restored Worktree is present before external Host launch

- **WHEN** Demand preparation succeeds and offline inventories reconcile a nonempty restored Worktree set
- **THEN** `opencode-preflight` SHALL reject detached Host launch without spawning the child
- **AND** the launcher SHALL NOT claim that the child owns a Demand Writer lease

#### Scenario: A newly admitted source has no persistent Writer

- **WHEN** the restored inventory is empty and all offline checks pass
- **THEN** the CLI MAY launch the external Host while holding its startup gate
- **AND** this alone SHALL NOT mark any later-created Worktree Restore Ready
