import { createLiveSink, inspector } from './sink.mjs';
import { hostEvent, hookObservation, sessionInfo, locationInfo, observedSession } from './projection.mjs';

import { ovaSurface } from './measurements.mjs';

// Keep public adapter import lazy, so setup and import failures can be observed.
export async function setupOva(context, sink, load = () => import('../../dist/index.js')) {
  let lookup, active = true;
  const record=(channel,raw,project)=>{
    if(!active)return;
    try {const projected=project(raw);if(!projected)return;sink.record(channel,projected);lookup?.observe(raw);}
    catch{sink.record('diagnostic',{code:'projection-failed',origin:channel});}
  };
  sink.record('lifecycle',{phase:'setup'});
  try {
    const {CAPABILITIES:C,createOpenCodeServerPlugin}=await load();
    const required=[C.serverLifecycle,C.sessionInspection,C.hostEventDelivery,C.executionObservation];
    if(required.some(v=>typeof v!=='string')) throw new Error('missing capability');
    const plugin=createOpenCodeServerPlugin({id:'ova-adapter-event-probe',requiredCapabilities:required,
      diagnostics(diagnostic){
        // Diagnostics may come from other adapter versions; do not persist arbitrary strings.
        const codes=['execution-observer-failed','host-event-delivery-failed'];
        sink.record('diagnostic',{code:codes.includes(diagnostic.code)?diagnostic.code:'adapter-diagnostic',severity:diagnostic.severity==='error'?'error':'warning'});
      },
      createBindings(bindings){
        const {observationLocation,sessionInspection}=bindings;
        sink.record('api-surface',ovaSurface(C,bindings));
        sink.record('location',locationInfo(observationLocation));
        lookup=inspector(sessionInspection ? id=>sessionInspection.get(id):undefined,sink,sessionInfo,observedSession);
        return {
          hostEventDelivery(raw,{signal}){if(!signal.aborted)record('event',raw,hostEvent);},
          executionObservation(raw){record('execution',raw,hookObservation);},
        };
      },
    });
    const dispose=await plugin.setup(context);
    sink.record('lifecycle',{phase:'ready',capabilities:required});
    return async()=>{
      if(!active)return;active=false;lookup?.stop();sink.record('lifecycle',{phase:'cleanup'});
      let timer;
      const closing=Promise.resolve().then(()=>dispose?.()).then(()=>true,()=>false);
      const ok=await Promise.race([closing,new Promise(resolve=>{timer=setTimeout(()=>resolve(false),1500);})]);
      clearTimeout(timer);
      if(!ok)sink.record('diagnostic',{code:'adapter-cleanup-incomplete'});
      await sink.close();
    };
  }catch{
    active=false;lookup?.stop();sink.record('diagnostic',{code:'adapter-setup-failed'});await sink.close();
    // Probe failure must not prevent native observation or normal host use.
    console.error('[OVA probe] adapter setup failed; see probe log');
    return undefined;
  }
}
export default {id:'ova-adapter-event-probe',async setup(context){try{return await setupOva(context,await createLiveSink('ova'));}catch{console.error('[OVA probe] could not initialize log');}}};
