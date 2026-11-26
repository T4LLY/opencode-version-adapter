/** Host location scope, not a guarantee about arbitrary Session locations. */
export interface ObservationLocation {
  readonly directory: string;
  readonly projectDirectory: string;
  readonly projectID: string;
  readonly workspaceID?: string;
}

interface ToolIdentity {
  readonly sessionID: string;
  readonly messageID: string;
  readonly callID: string;
  readonly tool: string;
  readonly agent: string;
  readonly codemode?: boolean;
  readonly input: unknown;
}

export type ExecutionObservation =
  | { readonly kind: "prompt"; readonly sessionID: string; readonly messageID: string; readonly prompt: unknown; readonly delivery: unknown }
  | { readonly kind: "model.resolve"; readonly sessionID: string; readonly agent: string; readonly requestKind: unknown; readonly model: unknown }
  | { readonly kind: "idle"; readonly sessionID: string; readonly background: unknown }
  | (ToolIdentity & { readonly kind: "tool.before" })
  | (ToolIdentity & { readonly kind: "tool.completed"; readonly result: unknown })
  | (ToolIdentity & { readonly kind: "tool.error"; readonly error: unknown });

/** Passive synchronous observer: copy/enqueue only; never performs admission. */
export type ExecutionObserver = (observation: ExecutionObservation) => void;
