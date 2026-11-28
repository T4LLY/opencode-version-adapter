import { alias } from './correlation.mjs';
const own=(o,k)=>o && typeof o==='object' ? Object.getOwnPropertyDescriptor(o,k)?.value : undefined;
const identity=(value)=>typeof value==='string' && value.length<=4096 ? alias(value):undefined;
const kinds=new Set(['mcp','builtin','built-in','plugin','custom','external','local','remote','stdio','http','sse','streamable-http','tool','codemode','native']);
const candidates=['origin','source','kind','type','toolType','transport'];
const identifiers=['id','name','tool','toolID','toolName','namespace','server','serverID','serverName','mcpServer','mcpServerID'];
function evidence(value) {
  if(!value || typeof value!=='object')return undefined;
  const names={},values={},present=[];
  for(const field of identifiers) {
    const v=own(value,field);if(v!==undefined){present.push(field);const id=identity(v);if(id)names[field]=id;}
  }
  for(const field of candidates) {
    const v=own(value,field);if(v!==undefined){present.push(field);if(kinds.has(v))values[field]=v;}
  }
  if(own(value,'mcp')!==undefined){present.push('mcp');if(typeof own(value,'mcp')==='boolean')values.mcp=own(value,'mcp');}
  return {present,names,values};
}
// Only fixed schema paths. No input/output bodies or arbitrary property names.
export function toolEvidence(value) {
  const result=own(value,'result'), metadata=own(value,'metadata'), resultMetadata=own(result,'metadata');
  const paths={root:value,tool:own(value,'tool'),source:own(value,'source'),origin:own(value,'origin'),mcp:own(value,'mcp'),options:own(value,'options'),metadata,metadataSource:own(metadata,'source'),metadataMcp:own(metadata,'mcp'),resultMetadata,resultMetadataSource:own(resultMetadata,'source'),resultMetadataMcp:own(resultMetadata,'mcp')};
  return Object.fromEntries(Object.entries(paths).map(([k,v])=>[k,evidence(v)]).filter(([,v])=>v?.present.length));
}
export function snapshotEvidence(value) {
  const ids={},present=[];
  for(const k of ['snapshot','snapshotID','beforeSnapshot','afterSnapshot','before','after']){
    const v=own(value,k);if(v===undefined)continue;present.push(k);
    const id=identity(v)??identity(own(v,'id'))??identity(own(v,'hash'));
    if(id)ids[k]=id;
  }
  const files=own(value,'files');
  return {present,ids,files:Array.isArray(files)?{count:files.length,aliases:files.slice(0,128).map(f=>identity(f)??identity(own(f,'path'))??identity(own(f,'file'))??null),truncated:files.length>128}:undefined};
}
function entries(value) {
  if(Array.isArray(value))return value;
  const data=own(value,'data');if(Array.isArray(data))return data;
  const files=own(value,'files');if(Array.isArray(files))return files;
  return undefined;
}
// Expose only aliases and fixed schema fields from the returned inventory.
// The raw response may include command lines, schemas or credentials.
export function catalogEvidence(value) {
  const rows=entries(value);
  return {array:!!rows,count:rows?.length,entries:rows?.slice(0,512).map(row=>({
    ...toolEvidence(row),
    tool:identity(own(row,'id')??own(row,'name')),
    connectionStatus:['connected','pending','disabled','failed','needs_auth'].includes(own(own(row,'status'),'status'))?own(own(row,'status'),'status'):undefined,
  })),truncated:rows?rows.length>512:undefined};
}
export function diffEvidence(value) {
  const rows=entries(value);
  return {array:!!rows,count:rows?.length,entries:rows?.slice(0,128).map(row=>{
    const present=['file','path','oldPath','newPath','before','after','diff','patch','hunks','additions','deletions','binary','more','status'].filter(k=>own(row,k)!==undefined);
    const counts={};for(const k of ['additions','deletions']){const v=own(row,k);if(Number.isSafeInteger(v)&&v>=0)counts[k]=v;}
    const patch=own(row,'patch')??own(row,'diff');
    const status=own(row,'status');
    return {file:identity(own(row,'file')??own(row,'path')),oldPath:identity(own(row,'oldPath')),newPath:identity(own(row,'newPath')),present,counts,status:['added','deleted','modified'].includes(status)?status:undefined,more:typeof own(row,'more')==='boolean'?own(row,'more'):undefined,patch:typeof patch==='string'?{bytes:Buffer.byteLength(patch,'utf8'),removedMarker:/(?:^|\n)-OVA_PROBE_BEFORE(?:\r?\n|$)/.test(patch),addedMarker:/(?:^|\n)\+OVA_PROBE_AFTER(?:\r?\n|$)/.test(patch)}:undefined};
  }),truncated:rows?rows.length>128:undefined};
}
