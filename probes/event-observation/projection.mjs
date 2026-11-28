import { alias } from './correlation.mjs';
import { toolEvidence, snapshotEvidence } from './evidence.mjs';
export { alias };

const events = new Set(`session.created session.agent.selected session.model.selected session.moved session.renamed session.metadata.updated session.permissions session.viewed session.archived session.unarchived session.usage.updated session.usage.recorded session.deleted session.forked session.inbox.delivered session.inbox.enqueued session.inbox.cancelled session.inbox.delivery.changed session.execution.started session.execution.succeeded session.execution.failed session.execution.interrupted session.instructions.updated session.synthetic session.skill.activated session.shell.started session.shell.ended session.step.started session.step.first-token session.step.streamed session.step.ended session.step.failed session.text.started session.text.delta session.text.ended session.tool.input.started session.tool.input.delta session.tool.input.ended session.tool.called session.tool.progress session.tool.success session.tool.failed session.retry.scheduled session.compaction.started session.compaction.delta session.compaction.ended session.compaction.failed session.revert.staged session.revert.cleared session.revert.committed form.created form.replied form.cancelled permission.asked permission.replied mcp.status.changed mcp.resources.changed experimental.mcp.event filesystem.changed vcs.branch.updated experimental.job.updated websearch.updated location.shutdown session.idle session.status`.split(' '));
const fields = new Set(`id type kind status data durable aggregateID seq version created location directory projectDirectory projectID workspaceID workspaceId project sessionID parentID childSessionID messageID assistantMessageID inboxID inputID callID jobID shellID requestID originMessageID taskID providerID modelID provider model variant agent tool codemode requestKind info input result output error name message text delta prompt delivery item payload parts content role source metadata files snapshot snapshotID beforeSnapshot afterSnapshot before after base head origin namespace server serverID serverName mcp mcpServer mcpServerID toolID toolName toolType transport options data hunks oldPath newPath binary cost tokens total cache read write reasoning inputTokens outputTokens started ended time finish rawFinish ordinal executed background command cwd shell exit exitCode signal timeout file path filepath filePath startLine endLine offset limit diff patch additions deletions added removed outputPath stdout stderr truncated form fields options value label title description answer state required hidden default key action resources save effect reply attempt decision retry delay reason at boundary native headers env system messages`.split(' '));
// Never descend into credentials, native provider state, reasoning or system prompts.
const opaque = new Set(['native','headers','env','system','reasoning','messages','info','answer','config','credentials','authentication']);
const enums = {
  status: ['completed','error','pending','answered','cancelled','running','failed','success'],
  delivery: ['steer','queue'], requestKind: ['primary','compaction','title','generate'], kind: ['primary','compaction','title','generate','codemode','shell','subagent','image','video','prompt','idle','model.resolve','tool.before','tool.completed','tool.error','user','synthetic'],
  type: ['text','file','image','tool','string','number','integer','boolean','multiselect','external','user','assistant','synthetic'],
  effect: ['allow','deny','ask'], reply: ['once','always','reject'],
  finish: ['stop','length','tool-calls','content-filter','error','other','unknown'],
  reason: ['user','shutdown','superseded','inactivity','auto','manual'],
};
const safeNumber = new Set(['seq','version','ordinal','exit','attempt','started','ended','created','at']);
const ids = ['sessionID','parentID','childSessionID','messageID','assistantMessageID','inboxID','inputID','callID','jobID','shellID','requestID','projectID','workspaceID','workspaceId','aggregateID'];
const own = (obj,k) => obj && typeof obj === 'object' ? Object.getOwnPropertyDescriptor(obj,k)?.value : undefined;

// Only schema field names appear verbatim. Arbitrary object keys, all arbitrary
// scalar values, accessors and binary content are omitted. No content hashing.
export function shape(value, depth = 0, budget = { left: 350 }, field = '') {
  if (budget.left-- <= 0 || depth > 7) return { type: 'truncated' };
  if (value === null) return { type: 'null' };
  const type = typeof value;
  if (opaque.has(field)) return { type: 'omitted' };
  if (type !== 'object') return { type };
  if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) return { type: 'binary' };
  if (Array.isArray(value)) return { type: 'array', count: value.length, sample: Array.from({length: Math.min(value.length,3)}, (_,i) => { const d=Object.getOwnPropertyDescriptor(value,String(i)); return d && 'value' in d ? shape(d.value,depth+1,budget,field) : {type:'omitted'}; }) };
  const out = Object.create(null);
  let unknown = 0;
  for (const k of Object.keys(value)) {
    if (!fields.has(k)) { unknown++; continue; }
    if (budget.left <= 0) break;
    const descriptor = Object.getOwnPropertyDescriptor(value,k);
    out[k] = descriptor && 'value' in descriptor ? shape(descriptor.value,depth+1,budget,k) : {type:'accessor'};
  }
  return { type: 'object', fields: out, unknownFields: unknown, ...(budget.left <= 0 ? {truncated:true}: {}) };
}

function identity(value) {
  const out = {};
  for (const name of ids) {
    const hashed = alias(own(value,name));
    if (hashed) out[name] = hashed;
  }
  return out;
}
function scalar(value) {
  const out = {};
  for (const [name, allowed] of Object.entries(enums)) {
    const v = own(value,name);
    if (allowed.includes(v)) out[name] = v;
  }
  for (const name of safeNumber) {
    const v = own(value,name);
    if (Number.isSafeInteger(v)) out[name] = v;
  }
  for (const name of ['codemode','executed']) {
    const v = own(value,name);
    if (typeof v === 'boolean') out[name] = v;
  }
  return out;
}
function names(value) {
  const model = own(value,'model');
  return { agent: alias(own(value,'agent')), tool: alias(own(value,'tool')), model: alias(typeof model === 'string' ? model : own(model,'id') ?? own(model,'modelID')), provider: alias(own(model,'providerID') ?? own(model,'provider')) };
}
export function hostEvent(raw) {
  const type = own(raw,'type');
  // Discard reasoning events entirely, including shape and timing records.
  if (typeof type === 'string' && type.startsWith('session.reasoning.')) return undefined;
  const data = own(raw,'data'), durable = own(raw,'durable'), form = own(data,'form'), shell = own(data,'shell');
  const source = own(data,'source'), item = own(data,'item');
  return {
    event: events.has(type) ? type : 'unknown', unknownEvent: events.has(type) ? undefined : alias(type),
    eventID: alias(own(raw,'id')), created: scalar(raw).created,
    durable: durable ? {...identity(durable), ...scalar(durable)} : undefined,
    eventLocation: locationInfo(own(raw,'location')),
    toolEvidence: typeof type === 'string' && (type.startsWith('session.tool.') || type.startsWith('mcp.') || type === 'experimental.mcp.event') ? toolEvidence(data) : undefined,
    snapshotEvidence: type === 'session.step.started' || type === 'session.step.ended' ? snapshotEvidence(data) : undefined,
    ids: {...identity(data), ...(type === 'form.created' ? identity(form) : {})},
    callID: typeof type === 'string' && type.startsWith('session.tool.') ? alias(own(data,'id')) : undefined,
    formID: alias(own(form,'id') ?? (type === 'form.replied' || type === 'form.cancelled' ? own(data,'id') : undefined)),
    permissionID: alias(type === 'permission.asked' ? own(data,'id') : own(data,'requestID')),
    permissionSource: source ? {...identity(source), callID:alias(own(source,'id'))} : undefined,
    shell: shell ? {...identity(shell), ...scalar(shell), id:alias(own(shell,'id'))} : undefined,
    values: scalar(data), inboxItem: item ? {ids:identity(item),values:scalar(item),payload:scalar(own(item,'payload'))} : undefined, names: {...names(data), ...(typeof type === 'string' && type.startsWith('session.tool.') ? {tool:alias(own(data,'name') ?? own(data,'tool'))} : {})},
    shape: shape(raw),
  };
}
export function hookObservation(raw, nativeTool = false) {
  const background = own(raw,'background');
  return {
    ids: {...identity(raw), ...(nativeTool ? {callID:alias(own(raw,'id'))} : {})},
    values: scalar(raw), names: names(raw),
    toolEvidence: nativeTool || ['tool.before','tool.completed','tool.error'].includes(own(raw,'kind')) ? toolEvidence(raw) : undefined,
    background: Array.isArray(background) ? background.slice(0,50).map(v=>({...identity(v), ...scalar(v)})) : undefined,
    shape: shape(raw),
  };
}
export function sessionInfo(raw) {
  const location = own(raw,'location');
  return { ids:{...identity(raw), id:alias(own(raw,'id')), ...identity(location)}, directory:alias(own(raw,'directory') ?? own(location,'directory')), shape:shape(raw) };
}
export function locationInfo(raw) {
  if(!raw)return undefined;
  return { ids:{...identity(raw), projectID:alias(own(raw,'projectID') ?? own(own(raw,'project'),'id'))}, directory:alias(own(raw,'directory')), projectDirectory:alias(own(raw,'projectDirectory') ?? own(own(raw,'project'),'directory')), shape:shape(raw) };
}
export function observedSession(raw) {
  const data = own(raw,'data');
  const id = own(raw,'sessionID') ?? own(data,'sessionID') ?? own(own(data,'form'),'sessionID');
  return typeof id === 'string' && id.startsWith('ses_') ? id : undefined;
}
