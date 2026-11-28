import { createHmac, randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

// Shared in one host, including separately loaded copies of the plugin.
const symbol = Symbol.for('ova.event-probe.v2.correlation');
const state = globalThis[symbol] ??= { key: randomBytes(32), persistent: false };
export const alias = value => typeof value === 'string' && value.length
  ? createHmac('sha256', state.key).update(value).digest('hex').slice(0,24) : undefined;
export const correlationInfo = () => ({mode:state.persistent?'temporary-key':'process-only',keyID:alias('ova-probe-correlation-v2')});

// A local key is deliberately NOT part of the JSONL. Retain it across the two
// measurement runs; never upload it. No fallback to incompatible aliases.
export async function loadCorrelationKey(directory) {
  await mkdir(directory,{recursive:true,mode:0o700});
  const file=join(directory,'correlation.key');
  try {await writeFile(file,randomBytes(32),{flag:'wx',mode:0o600});}
  catch(error){if(error?.code!=='EEXIST')throw error;}
  for(let attempt=0;attempt<20;attempt++) {
    const key=await readFile(file);
    if(key.length===32)return key;
    // Another host may still be writing the newly created file.
    await new Promise(resolve=>setTimeout(resolve,25));
  }
  throw new Error('invalid probe correlation key');
}
export async function initializeCorrelation(directory) {
  const key=await loadCorrelationKey(directory);
  if(state.persistent && !state.key.equals(key))throw new Error('probe key changed while active');
  state.key=key;state.persistent=true;
  return correlationInfo();
}
