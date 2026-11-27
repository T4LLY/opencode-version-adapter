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
