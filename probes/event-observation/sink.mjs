import { mkdir, writeFile, appendFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { initializeCorrelation } from './correlation.mjs';

export const probeDirectory = join(tmpdir(), 'opencode-version-adapter', 'event-observation');
export async function createLiveSink(source) {
  const correlation=await initializeCorrelation(probeDirectory);
  const sink=await createSink(source);
  sink.record('correlation',correlation);
  return sink;
}

export async function createSink(source, directory = probeDirectory, write = appendFile) {
  await mkdir(directory, {recursive:true,mode:0o700});
  const file = join(directory, `${source}-${process.pid}-${randomUUID()}.jsonl`);
  await writeFile(file,'',{flag:'wx',mode:0o600});
  let queue = [], sequence = 0, dropped = 0, active = true, failed = false, pending;
  const limit = 2048;
  function kick() {
    if (pending || failed || !queue.length) return;
    pending = Promise.resolve().then(async () => {
      while (queue.length && !failed) {
        const batch = queue.splice(0,128).join('');
        await write(file,batch,'utf8');
      }
    }).catch(() => { failed = true; queue = []; console.error(`[OVA probe ${source}] write failed; capture stopped`); }).finally(() => {pending = undefined; kick();});
  }
  function line(channel, payload) {
    return JSON.stringify({schema:2,source,pid:process.pid,sequence:++sequence,receivedAt:new Date().toISOString(),monotonicNs:process.hrtime.bigint().toString(),channel,...payload})+'\n';
  }
  return {
    file,
    record(channel, payload = {}) {
      if (!active || failed) return;
      if (queue.length >= limit) {dropped++; return;}
      if (dropped && queue.length < limit-1) { queue.push(line('diagnostic',{code:'queue-overflow',dropped})); dropped=0; }
      queue.push(line(channel,payload)); kick();
    },
    async close() {
      if (!active) return;
      active=false;
      if (!failed) {queue.push(line('lifecycle',{phase:'closed',dropped})); kick();}
      while (pending) await pending;
    },
  };
}

// Optional read-only lookup, once per observed session; failed lookups can retry.
export function inspector(get, sink, project, observeSession) {
  const seen = new Map();
  let active = true;
  return {
    observe(raw) {
      if (!active || !get) return;
      const id = observeSession(raw);
      if (!id) return;
      const prev = seen.get(id);
      if (prev?.pending || prev?.done || (prev?.attempts ?? 0) >= 3 || (!prev && seen.size >= 4096)) return;
      const state = {pending:true,attempts:(prev?.attempts ?? 0)+1};
      seen.set(id,state);
      Promise.resolve().then(()=>get(id)).then(value=>{
        if (active) sink.record('session.get',{status:'ok',...project(value)});
        state.done=true;
      }).catch(()=>{if(active) sink.record('session.get',{status:'failed'});}).finally(()=>{state.pending=false;});
    },
    stop() {active=false;seen.clear();},
  };
}
