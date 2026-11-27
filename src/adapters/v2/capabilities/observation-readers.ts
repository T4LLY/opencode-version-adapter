import { CAPABILITIES } from "../../../contract/capabilities.js";
import type { ToolCatalog, VcsDiffReader, WorkingDiffEntry } from "../../../contract/observation-readers.js";
import type { V2CapabilityAdapter } from "../adapter.js";
import { isRecord } from "../host-data.js";

async function read(context: unknown, domain: string, method: string, args: unknown[] = []): Promise<unknown[]> {
  const owner = isRecord(context) ? context[domain] : undefined;
  if (!isRecord(owner) || typeof owner[method] !== "function") throw new Error("Host observation reader unavailable");
  const fn = owner[method];
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const value: unknown = await Promise.race([
      Promise.resolve().then(() => Reflect.apply(fn, owner, args)),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("Host observation reader timeout")), 5000); }),
    ]);
    if (!Array.isArray(value)) throw new TypeError("Invalid host observation reader response");
    return value;
  } finally { if (timer !== undefined) clearTimeout(timer); }
}
const nonempty = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const count = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;

export function createV2ToolCatalog(context: unknown): ToolCatalog {
  return Object.freeze({ async mcpTools() {
    const [tools, servers] = await Promise.all([read(context,"tool","list"), read(context,"mcp","list")]);
    const namespaces = new Map<string,number>();
    for (const s of servers) {
      if (!isRecord(s) || !nonempty(s.name)) throw new TypeError("Invalid MCP catalog entry");
      namespaces.set(s.name,(namespaces.get(s.name) ?? 0)+1);
    }
    const identities = new Map<string, string | undefined>();
    for (const t of tools) {
      if (!isRecord(t) || !nonempty(t.id)) throw new TypeError("Invalid tool catalog entry");
      const ns = isRecord(t.options) ? t.options.namespace : undefined;
      identities.set(t.id, identities.has(t.id) ? undefined : nonempty(ns) && namespaces.get(ns) === 1 ? ns : undefined);
    }
    return [...identities].flatMap(([id,namespace]) => namespace === undefined ? [] : [{id,namespace}]);
  } });
}
export function createV2VcsDiffReader(context: unknown): VcsDiffReader {
  return Object.freeze({ async working() {
    const values = await read(context,"vcs","diff",[{mode:"working",context:3}]);
    return values.map((v): WorkingDiffEntry => {
      if (!isRecord(v) || !nonempty(v.file)) throw new TypeError("Invalid VCS diff entry");
      return { file:v.file, ...(typeof v.patch === "string" ? {patch:v.patch} : {}),
        ...(count(v.additions) ? {additions:v.additions} : {}), ...(count(v.deletions) ? {deletions:v.deletions} : {}),
        ...(nonempty(v.status) ? {status:v.status} : {}) };
    });
  } });
}
// Reader methods are best effort; absent host methods fail on use, not on plugin setup.
export function createV2ObservationReaderCapabilities(): V2CapabilityAdapter<unknown>[] {
  return [CAPABILITIES.toolCatalog,CAPABILITIES.vcsDiff].map(capability => ({capability,install() { /* read-only controller supplied at binding creation */ }}));
}
