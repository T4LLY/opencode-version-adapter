/** Read-only catalog evidence. Only exact tool IDs with a unique matching MCP namespace qualify. */
export interface McpToolIdentity {
  readonly id: string;
  readonly namespace: string;
}
export interface ToolCatalog {
  mcpTools(): Promise<readonly McpToolIdentity[]>;
}
/** A host-reported working-tree diff, not a Session or Step snapshot. */
export interface WorkingDiffEntry {
  readonly file: string;
  readonly patch?: string;
  readonly additions?: number;
  readonly deletions?: number;
  readonly status?: string;
}
export interface VcsDiffReader {
  working(): Promise<readonly WorkingDiffEntry[]>;
}
