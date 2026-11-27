## ADDED Requirements

### Requirement: Opt-in read-only observation controllers
OVA SHALL provide generation-independent tool catalog and working VCS diff readers only to factories requesting the corresponding V2 capabilities. V1 SHALL report them unsupported. The readers SHALL NOT mutate host state or call a model.

#### Scenario: Existing consumer
- **WHEN** a consumer does not request these capabilities
- **THEN** no reader is exposed or invoked

#### Scenario: Catalog identity
- **WHEN** a unique tool ID has a namespace matching a unique MCP server name
- **THEN** return that identity and namespace without inferring other tools' origin

#### Scenario: Working diff
- **WHEN** a consumer requests a working diff
- **THEN** return observed file, patch, counts and status where available
- **AND** do not claim a Session or Step Snapshot

#### Scenario: Reader unavailable
- **WHEN** a host method is missing, rejects, times out or returns invalid data
- **THEN** reject the individual read without modifying other host capabilities
