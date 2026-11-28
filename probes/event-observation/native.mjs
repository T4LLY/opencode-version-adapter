import { createLiveSink, inspector } from './sink.mjs';
import { hostEvent, hookObservation, locationInfo, sessionInfo, observedSession } from './projection.mjs';

import { createMeasurements, measurementTarget, nativeSurface } from './measurements.mjs';

const hooks = {
  session: ['prompt','experimental.model.resolve','experimental.idle','retry','compaction','fork'],
  tool: ['execute.before','execute.after'],
  shell: ['create.before'], permission: ['evaluate'],
};
export async function setupNative(context, sink, target) {
  let active = true, iterator, pump;
  const registrations = [];
  sink.record('api-surface',{domains:nativeSurface(context)});
  const measurements=createMeasurements(context,sink,target);
  const lookup = inspector(typeof context.session?.get === 'function' ? id=>context.session.get({sessionID:id}) : undefined,sink,sessionInfo,observedSession);
  const record = (channel, raw, project) => {
    if (!active) return;
    try {
      const projection=project(raw);
      if (!projection) return;
      sink.record(channel,projection); lookup.observe(raw);
    } catch {sink.record('diagnostic',{code:'projection-failed',origin:channel});}
  };
  sink.record('lifecycle',{phase:'setup'});
  try {sink.record('location',locationInfo(context.location));} catch {sink.record('diagnostic',{code:'location-failed'});}
  try {
    iterator=context.event.subscribe()[Symbol.asyncIterator]();
    sink.record('registration',{target:'event.subscribe',status:'ok'});
    pump=(async()=>{try {
      while(active) {const next=await iterator.next(); if(!active) return; if(next.done){sink.record('lifecycle',{phase:'stream-ended'});return;} record('event',next.value,hostEvent); measurements.observe(next.value);}
    } catch {if(active) sink.record('diagnostic',{code:'stream-failed'});}})();
  } catch {sink.record('registration',{target:'event.subscribe',status:'failed'});}
  for (const [domain,names] of Object.entries(hooks)) for (const name of names) {
    const channel=`${domain}.${name}`;
    try {
      const registration=await context[domain].hook(name,raw=>record(channel,raw,v=>hookObservation(v,domain==='tool')));
      if(typeof registration?.dispose!=='function') throw new Error('not disposable');
      registrations.push(registration);
      sink.record('registration',{target:channel,status:'ok'});
    } catch {sink.record('registration',{target:channel,status:'failed'});}
  }
  sink.record('lifecycle',{phase:'ready'});
  return async()=>{
    if(!active) return;
    active=false;measurements.stop();lookup.stop();sink.record('lifecycle',{phase:'cleanup'});
    for(const registration of registrations.reverse()) try{await registration.dispose();}catch{sink.record('diagnostic',{code:'dispose-failed'});}
    // Some iterators cannot resolve return() until next() completes. Do not hang host teardown.
    if(iterator) {
      let timer;
      const closing=Promise.resolve().then(()=>iterator.return?.()).then(()=>pump).then(()=>true,()=>false);
      const ok=await Promise.race([closing,new Promise(resolve=>{timer=setTimeout(()=>resolve(false),1000);})]);
      clearTimeout(timer);
      if(!ok)sink.record('diagnostic',{code:'stream-cleanup-incomplete'});
    }
    await sink.close();
  };
}
export default {
  id:'ova-native-event-probe',
  async setup(context) {try{return await setupNative(context,await createLiveSink('native'),await measurementTarget());}catch{console.error('[OVA probe] native setup failed');}},
};
