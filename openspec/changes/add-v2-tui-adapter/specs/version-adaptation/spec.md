## ADDED Requirements
### Requirement: Native Promise RPC handler normalization
The V2 RPC bridge SHALL register Promise-returning native handlers while retaining the existing portable synchronous-or-asynchronous consumer handler contract.

#### Scenario: Consumer handler returns or throws synchronously
- **WHEN** the native host invokes a registered consumer handler
- **THEN** the bridge returns a Promise resolving to its output or rejecting with its error, including for synchronous consumers.
