import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { probeDirectory } from './sink.mjs';
import { alias } from './correlation.mjs';
import { catalogEvidence, diffEvidence } from './evidence.mjs';

const candidates={session:['get','diff','log','history','messages','list'],event:['subscribe','replay','log'],tool:['list'],mcp:['list'],vcs:['get','diff','status'],snapshot:['get','diff','list']};
function inspect(value,key) {
  try {const v=value?.[key];return typeof v==='function'?'function':v===undefined?'absent':typeof v;}
  catch{return 'access-failed';}
}
// Candidate names are not claims that these APIs exist in the installed version.
export function nativeSurface(context) {
  const result={};
  for(const [domain,methods] of Object.entries(candidates)) {
    try {const value=context[domain];result[domain]={state:value===undefined?'absent':typeof value,methods:Object.fromEntries(methods.map(name=>[name,inspect(value,name)]))};}
    catch {result[domain]={state:'access-failed'};}
  }
  return result;
}
export function ovaSurface(capabilities,bindings) {
  return {capabilities:Object.fromEntries(['sessionInspection','executionObservation','hostEventDelivery','mcpInspection','toolCatalog','snapshotDiff','sessionDiff','hostEventReplay','sessionLog','vcsDiff'].map(key=>[key,inspect(capabilities,key)])),bindings:Object.fromEntries(['sessionInspection','mcpInspection','toolCatalog','snapshotDiff','sessionDiff','hostEventReplay','sessionLog','vcsDiff'].map(key=>[key,inspect(bindings,key)]))};
}
const canonical=path=>typeof path==='string'&&path.length? (process.platform==='win32'?resolve(path).toLowerCase():resolve(path)):undefined;
export async function measurementTarget(directory=probeDirectory) {
  try {const value=(await readFile(join(directory,'measurement-target.txt'),'utf8')).replace(/^\uFEFF/,'').trim();return value?canonical(value):undefined;}
  catch {return undefined;}
}
// Calls documented read-only methods only in the explicitly selected disposable
// directory. Never call an unverified snapshot/replay method or mutate the host.
export function createMeasurements(context,sink,target) {
  const directory=canonical(context.location?.directory);
  const enabled=!!target && directory===canonical(target);
  let active=true, catalogStarted=false, diffCount=0, diffPending=false;
  sink.record('measurement-mode',{enabled,directory:alias(context.location?.directory)});
  function run(name,domain,method,args,project,details={}) {
    if(!active||!enabled)return;
    const start=Date.now();
    sink.record('measurement',{name,status:'started',...details});
    const task=(async()=>{
      let timer;
      try {
        const fn=context[domain]?.[method];
        if(typeof fn!=='function'){if(active)sink.record('measurement',{name,status:'unavailable',...details});return;}
        const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('timeout')),5000);timer.unref?.();});
        const value=await Promise.race([Promise.resolve().then(()=>fn.apply(context[domain],args)),timeout]);
        if(active)sink.record('measurement',{name,status:'ok',durationMs:Date.now()-start,...details,evidence:project(value)});
      }catch{if(active)sink.record('measurement',{name,status:'failed-or-timeout',durationMs:Date.now()-start,...details});}
      finally{clearTimeout(timer);}
    })();
    return task;
  }
  return {
    observe(raw) {
      try {
      if(!active||!enabled||canonical(raw?.location?.directory)!==directory)return;
      if(!catalogStarted && (raw.type==='session.tool.called'||raw.type==='session.step.started')){
        catalogStarted=true;run('tool.list','tool','list',[],catalogEvidence);run('mcp.list','mcp','list',[],catalogEvidence);
      }
      if(raw.type==='session.step.ended'&&Array.isArray(raw.data?.files)&&raw.data.files.length&&diffCount<4&&!diffPending){
        diffCount++;diffPending=true;
        const task=run('vcs.diff.working','vcs','diff',[{mode:'working',context:3}],diffEvidence,{triggerEventID:alias(raw.id),sessionID:alias(raw.data.sessionID)});
        task?.finally(()=>{diffPending=false;});
      }
      }catch {if(active)sink.record('diagnostic',{code:'measurement-observation-failed'});}
    },
    stop(){active=false;},
  };
}
