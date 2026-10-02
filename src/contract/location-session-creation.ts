/** Request for starting one parentless Session at a concrete local directory. */
export interface LocationSessionCreateRequest {
  readonly directory: string;
  readonly title?: string;
}

/** Minimum host identity returned for a root Session created at a location. */
export interface LocationSessionInfo {
  readonly id: string;
  readonly directory: string;
  readonly workspaceId?: string;
}

/** Host-owned control-plane operation for starting a root Session at a local location. */
export interface LocationSessionCreator {
  create(input: LocationSessionCreateRequest): Promise<LocationSessionInfo>;
}
