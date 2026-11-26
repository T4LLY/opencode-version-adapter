## ADDED Requirements
### Requirement: Optional plugin RPC registration
The adapter SHALL expose an opt-in RPC controller to the server bindings factory when the V2 host provides RPC registration, without requiring RPC on V1 or older V2 hosts.

#### Scenario: Compatible V2 host
- **WHEN** an opted-in consumer registers a portable RPC definition during binding setup
- **THEN** the controller forwards method registration and event publication to the host and disposes the registration on setup failure or teardown.

#### Scenario: Unsupported or non-opted-in host
- **WHEN** a V1 host, V2 host without registration, or non-opted-in consumer initializes
- **THEN** the factory receives no RPC controller and existing capabilities remain unchanged.
