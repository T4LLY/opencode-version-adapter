import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createSink } from './sink.mjs';
import { hostEvent, hookObservation, shape, alias } from './projection.mjs';
import { setupNative } from './native.mjs';
import { setupOva } from './ova.mjs';

const turn=()=>new Promise(resolve=>setImmediate(resolve));
function fakeHost() {
  const hooks=new Map(), consumers=new Set();
  const location={directory:'SECRET_PATH',project:{id:'project_example',directory:'SECRET_PATH'}};
  const domain=name=>({async hook(h,callback){const k=`${name}.${h}`;const list=hooks.get(k)??new Set();hooks.set(k,list);list.add(callback);return {async dispose(){list.delete(callback);}};}});
  return {
    context:{location,session:{...domain('session'),async get({sessionID}){return {id:sessionID,parentID:'ses_parent',location};}},tool:domain('tool'),shell:domain('shell'),permission:domain('permission'),event:{subscribe(){
      let pending,done=false;const queue=[];
      const consumer={push(value){if(pending){const p=pending;pending=undefined;p({value,done:false});}else queue.push(value);}};consumers.add(consumer);
      return {[Symbol.asyncIterator](){return this;},next(){return done?Promise.resolve({done:true}):queue.length?Promise.resolve({value:queue.shift(),done:false}):new Promise(r=>{pending=r;});},async return(){done=true;consumers.delete(consumer);pending?.({done:true});return {done:true};}};
    }}},
    emit(event){for(const c of consumers)c.push(event);},
    fire(name,event){for(const cb of hooks.get(name)??[])cb(event);},
    get registrations(){return [...hooks.values()].reduce((n,s)=>n+s.size,0);},
    get subscriptions(){return consumers.size;},
  };
}
const tool={sessionID:'ses_example',messageID:'msg_example',id:'call_example',tool:'private_tool',agent:'private_agent',codemode:true,input:{command:'SECRET_COMMAND',SECRET_KEY:'SECRET_VALUE'},status:'completed',result:{content:[{type:'text',text:'SECRET_RESULT'}]}};
const event={id:'evt_example',type:'session.tool.success',created:123,durable:{aggregateID:'ses_example',seq:3,version:2},data:{sessionID:'ses_example',assistantMessageID:'msg_example',id:'call_example',content:tool.result.content}};
const lines=async sink=>(await readFile(sink.file,'utf8')).trim().split('\n').filter(Boolean).map(JSON.parse);

test('projection preserves correlation and schema without content, arbitrary keys or reasoning',()=>{
  const a=hostEvent(event),b=hookObservation(tool,true);
  assert.equal(a.callID,b.ids.callID);assert.equal(a.ids.sessionID,b.ids.sessionID);assert.equal(a.ids.assistantMessageID,b.ids.messageID);
  assert.equal(a.durable.seq,3);assert.equal(b.values.codemode,true);
  assert.equal(b.shape.fields.result.fields.content.type,'array');
  assert.equal(b.shape.fields.input.unknownFields,1);
  assert.equal(hostEvent({type:'session.reasoning.ended',data:{text:'SECRET_REASON'}}),undefined);
  const unknown=hostEvent({type:'SECRET_EVENT',data:{SECRET_KEY:'SECRET_VALUE'}});assert.equal(unknown.event,'unknown');
  assert.doesNotMatch(JSON.stringify([a,b,unknown]),/SECRET|ses_example|msg_example|call_example|private_tool|private_agent/);
  const cyclic={input:{}};cyclic.input=cyclic;assert.doesNotThrow(()=>JSON.stringify(shape(cyclic)));
  const getter={};Object.defineProperty(getter,'text',{enumerable:true,get(){throw Error('accessor invoked');}});assert.equal(shape(getter).fields.text.type,'accessor');
});
test('native captures events, hooks and lookup; teardown stops delivery',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'ova-probe-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  const sink=await createSink('native',dir),host=fakeHost();const stop=await setupNative(host.context,sink);
  host.fire('tool.execute.after',tool);host.emit(event);host.emit({type:'session.reasoning.delta',data:{text:'SECRET'}});await turn();await turn();
  await stop();host.fire('tool.execute.after',tool);assert.equal(host.registrations,0);assert.equal(host.subscriptions,0);
  const rows=await lines(sink);assert.equal(rows.filter(r=>r.channel==='event').length,1);
  assert.equal(rows.filter(r=>r.channel==='tool.execute.after').length,1);assert.ok(rows.some(r=>r.channel==='session.get'&&r.ids.parentID===alias('ses_parent')));
  assert.equal(rows.at(-1).phase,'closed');assert.doesNotMatch(JSON.stringify(rows),/SECRET|ses_example/);assert.deepEqual(rows.map(r=>r.sequence),rows.map((_,i)=>i+1));
});
test('OVA setup failures are visible without raw exception text',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'ova-probe-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  const sink=await createSink('ova',dir);assert.equal(await setupOva({},sink,async()=>{throw Error('SECRET')}),undefined);
  const rows=await lines(sink);assert.ok(rows.some(r=>r.code==='adapter-setup-failed'));assert.doesNotMatch(JSON.stringify(rows),/SECRET/);
});
test('actual built OVA and Native receive the same event and correlated tool identity',async t=>{
  try{await access(new URL('../../dist/index.js',import.meta.url));}catch{t.skip('npm run build required for actual adapter integration');return;}
  const dir=await mkdtemp(join(tmpdir(),'ova-probe-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  const native=await createSink('native',dir),ova=await createSink('ova',dir),host=fakeHost();
  const a=await setupNative(host.context,native),b=await setupOva(host.context,ova);
  try{
    assert.equal(typeof b,'function');host.fire('tool.execute.after',tool);host.emit(event);await turn();await turn();
  }finally{await a();await b?.();}
  const n=await lines(native),o=await lines(ova);assert.equal(n.find(r=>r.channel==='event').eventID,o.find(r=>r.channel==='event').eventID);
  assert.equal(n.find(r=>r.channel==='tool.execute.after').ids.callID,o.find(r=>r.channel==='execution').ids.callID);
  assert.ok(o.some(r=>r.channel==='session.get'&&r.ids.parentID===alias('ses_parent')));assert.equal(host.registrations,0);assert.equal(host.subscriptions,0);
});
test('bounded writer records overflow and drains on close',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'ova-probe-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  const sink=await createSink('native',dir);for(let i=0;i<2100;i++)sink.record('event',{event:'session.created'});await sink.close();
  const rows=await lines(sink);assert.equal(rows.length,2049);assert.equal(rows.at(-1).dropped,52);
});

test('default sinks write outside the repository in the OS temporary directory',async t=>{
  const expected=join(tmpdir(),'opencode-version-adapter','event-observation');
  for(const source of ['native','ova']) {
    const sink=await createSink(source);
    t.after(async()=>{await sink.close();await rm(sink.file,{force:true});});
    assert.equal(dirname(sink.file),expected);
    sink.record('event',{event:'session.created'});await sink.close();
    const rows=await lines(sink);assert.equal(rows[0].source,source);assert.equal(rows[0].event,'session.created');
  }
});

test('extended projections correlate MCP origin and snapshot file aliases without raw data',async()=>{
  const {toolEvidence,snapshotEvidence,diffEvidence,catalogEvidence}=await import('./evidence.mjs');
  const mcp={tool:'SECRET_TOOL',metadata:{source:{type:'mcp',serverID:'SECRET_SERVER'},SECRET_KEY:'SECRET_VALUE'},result:{metadata:{origin:'mcp'}}};
  const projected=hookObservation({...mcp,kind:'tool.completed'});
  assert.equal(projected.toolEvidence.metadataSource.names.serverID,alias('SECRET_SERVER'));
  assert.equal(projected.toolEvidence.metadataSource.values.type,'mcp');
  const catalog=catalogEvidence([{id:'SECRET_TOOL',origin:'mcp',description:'SECRET_TEXT'}]);
  assert.equal(catalog.entries[0].tool,projected.names.tool);
  const snapshots=snapshotEvidence({snapshot:'SECRET_SNAPSHOT',files:['SECRET_FILE']});
  const diff=diffEvidence({data:[{file:'SECRET_FILE',patch:'-OVA_PROBE_BEFORE\n+OVA_PROBE_AFTER\nSECRET_BODY',additions:1,deletions:1,more:true}]});
  assert.equal(snapshots.files.aliases[0],diff.entries[0].file);
  assert.equal(diff.entries[0].patch.addedMarker,true);assert.equal(diff.entries[0].patch.removedMarker,true);assert.equal(diff.entries[0].more,true);
  assert.doesNotMatch(JSON.stringify([projected,catalog,snapshots,diff,toolEvidence(mcp)]),/SECRET|OVA_PROBE_AFTER/);
  assert.equal(hostEvent({type:'mcp.status.changed',data:{}}).event,'mcp.status.changed');
});

test('read-only measurements are opt-in and ignore foreign global-bus events',async t=>{
  const {createMeasurements,nativeSurface}=await import('./measurements.mjs');
  const directory=await mkdtemp(join(tmpdir(),'ova-measure-'));t.after(()=>rm(directory,{recursive:true,force:true}));
  const sink=await createSink('native',directory), calls=[];
  const context={location:{directory},tool:{async list(){calls.push('tool');return [{id:'SECRET_TOOL',origin:'mcp'}];}},mcp:{async list(){calls.push('mcp');return {data:[]};}},vcs:{async diff(input){calls.push(input);return {data:[{file:'SECRET_FILE',patch:'+OVA_PROBE_AFTER'}]};}}};
  assert.equal(nativeSurface(context).snapshot.state,'absent');assert.equal(nativeSurface(context).tool.methods.list,'function');
  const input={type:'session.step.ended',id:'evt_private',location:{directory},data:{sessionID:'ses_private',files:['SECRET_FILE']}};
  const disabled=createMeasurements(context,sink,undefined);disabled.observe(input);disabled.stop();
  const active=createMeasurements(context,sink,directory);active.observe({...input,location:{directory:join(directory,'foreign')}});await turn();assert.deepEqual(calls,[]);
  active.observe({...input,type:'session.step.started'});active.observe(input);active.observe(input);await turn();await turn();active.stop();await sink.close();
  assert.deepEqual(calls,['tool','mcp',{mode:'working',context:3}]);
  const rows=await lines(sink);assert.equal(rows.filter(r=>r.channel==='measurement'&&r.status==='ok').length,3);
  assert.doesNotMatch(JSON.stringify(rows),/SECRET|evt_private|ses_private/);
});

test('temporary correlation key is shared by independent processes and contains no raw identifiers in their output',async t=>{
  const {execFile}=await import('node:child_process');const {promisify}=await import('node:util');const exec=promisify(execFile);
  const directory=await mkdtemp(join(tmpdir(),'ova-key-'));t.after(()=>rm(directory,{recursive:true,force:true}));
  const url=new URL('./correlation.mjs',import.meta.url).href;
  const source=`import {initializeCorrelation,alias} from ${JSON.stringify(url)};const info=await initializeCorrelation(process.argv[1]);console.log(JSON.stringify({info,id:alias('ses_SECRET')}));`;
  const args=['--input-type=module','-e',source,directory];
  const [a,b]=await Promise.all([exec(process.execPath,args),exec(process.execPath,args)]);
  assert.deepEqual(JSON.parse(a.stdout),JSON.parse(b.stdout));assert.doesNotMatch(a.stdout,/SECRET/);
  assert.equal((await readFile(join(directory,'correlation.key'))).length,32);
});

test('API diff and replay projection accepts JSON, JSONL and SSE; rejects unknown responses without saving bodies',async()=>{
  const {projectApiResponse}=await import('./api-probe.mjs');const rows=[],sink={record:(channel,value)=>rows.push({channel,...value})};
  assert.equal(projectApiResponse('diff',JSON.stringify({data:[{file:'SECRET_FILE',patch:'-OVA_PROBE_BEFORE\n+OVA_PROBE_AFTER\nSECRET_BODY'}]}),sink),true);
  const watermark={type:'log.synced',aggregateID:'ses_example',seq:4};
  const reasoning={type:'session.reasoning.ended',id:'SECRET_REASON',data:{text:'SECRET_BODY'}};
  const payload=[event,reasoning,watermark];
  for(const text of [JSON.stringify(payload),payload.map(v=>JSON.stringify(v)).join('\n'),payload.map(v=>'data: '+JSON.stringify(v)+'\n\n').join('')])assert.equal(projectApiResponse('log',text,sink),true);
  assert.equal(rows.filter(r=>r.channel==='api-event').length,3);
  assert.equal(rows.find(r=>r.channel==='api-event').eventID,hostEvent(event).eventID);
  assert.equal(rows.find(r=>r.channel==='api-watermark').seq,4);
  assert.equal(projectApiResponse('log','SECRET_ERROR',sink),false);
  assert.doesNotMatch(JSON.stringify(rows),/SECRET|ses_example/);
});
