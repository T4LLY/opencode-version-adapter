// Development-only: pipe the OpenCode CLI's read-only API response into this
// process. Raw content never enters the JSONL sink or terminal output here.
import { pathToFileURL } from 'node:url';
import { createLiveSink } from './sink.mjs';
import { alias } from './correlation.mjs';
import { hostEvent, shape } from './projection.mjs';
import { diffEvidence } from './evidence.mjs';
const own=(o,k)=>o&&typeof o==='object'?Object.getOwnPropertyDescriptor(o,k)?.value:undefined;
const MAX_BYTES=16*1024*1024, MAX_ROWS=1000;
export async function readResponse(input) {
  const chunks=[];let size=0;
  for await(const value of input){const chunk=Buffer.isBuffer(value)?value:Buffer.from(value);size+=chunk.length;if(size>MAX_BYTES)throw Error('response limit');chunks.push(chunk);}
  return Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/,'');
}
function decode(text) {
  if(!text.trim())throw Error('empty response');
  try{return [JSON.parse(text)];}catch{}
  // Handle JSONL and SSE without persisting any unrecognized line or error.
  const lines=text.split(/\r?\n/),rows=[];let data=[];
  const flush=()=>{if(data.length){rows.push(JSON.parse(data.join('\n')));data=[];}};
  for(const line of lines){
    if(!line.trim()){flush();continue;}
    if(line.startsWith('data:')){data.push(line.slice(5).trimStart());continue;}
    if(/^(?:event:|id:|retry:|:)/.test(line))continue;
    flush();rows.push(JSON.parse(line));
  }
  flush();return rows;
}
function logRows(decoded) {
  if(decoded.length!==1)return decoded;
  const single=decoded[0];
  if(Array.isArray(single))return single;
  for(const key of ['data','events','items']){const rows=own(single,key);if(Array.isArray(rows))return rows;}
  return decoded;
}
export function projectApiResponse(mode,text,sink) {
  if(!['diff','log'].includes(mode))throw Error('unknown measurement');
  let decoded;
  try{decoded=decode(text);}catch{sink.record('api-measurement',{mode,status:'unrecognized-response'});return false;}
  if(mode==='diff'){
    const value=decoded.length===1?decoded[0]:undefined,evidence=diffEvidence(value);
    sink.record('api-measurement',{mode,status:evidence.array?'parsed':'unrecognized-response',evidence,shape:shape(value)});
    return evidence.array;
  }
  const rows=logRows(decoded);let events=0,synced=0,excluded=0,unrecognized=0;
  for(const row of rows.slice(0,MAX_ROWS)){
    if(own(row,'type')==='log.synced'){
      const seq=own(row,'seq');sink.record('api-watermark',{aggregateID:alias(own(row,'aggregateID')),seq:Number.isSafeInteger(seq)?seq:undefined});synced++;continue;
    }
    const event=own(row,'type')==='log.event'?own(row,'event'):row;
    const type=own(event,'type');
    if(typeof type==='string' && type.startsWith('session.reasoning.')){excluded++;continue;}
    if(typeof type!=='string'||typeof own(event,'id')!=='string'||!own(event,'data')){unrecognized++;continue;}
    const projection=hostEvent(event);if(projection){sink.record('api-event',projection);events++;}
  }
  const status=unrecognized?'unrecognized-rows':rows.length>MAX_ROWS?'truncated':events||synced||excluded?'parsed':'empty';
  sink.record('api-measurement',{mode,status,receivedRows:rows.length,events,synced,excluded,unrecognized,truncated:rows.length>MAX_ROWS});
  return status==='parsed'||status==='empty';
}
async function main(){
  const mode=process.argv[2];if(!['diff','log'].includes(mode)){console.error('usage: node api-probe.mjs diff|log (pipe read-only API response via stdin)');process.exitCode=2;return;}
  let sink;
  try {sink=await createLiveSink('api');const text=await readResponse(process.stdin);if(!projectApiResponse(mode,text,sink))process.exitCode=1;}
  catch {sink?.record('api-measurement',{mode,status:'capture-failed'});console.error('[OVA probe] API capture failed');process.exitCode=1;}
  finally {await sink?.close();}
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)await main();
