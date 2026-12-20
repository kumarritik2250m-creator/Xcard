import {mergeTransactions} from "./payment-engine.js";
// Pure helpers for the offline-first sync engine (unit-tested in tests/sync-core.test.js).
export const BASE_MS=2000,MAX_MS=300000;
/** Exponential backoff with full jitter. attempt starts at 1. rand in [0,1). */
export function backoffMs(attempt,rand=Math.random()){
  const cap=Math.min(MAX_MS,BASE_MS*Math.pow(2,Math.max(0,attempt-1)));
  return Math.max(BASE_MS/2,Math.floor(cap/2+rand*cap/2));
}
/** Union by id. `prefer` ('local'|'remote') wins for ids present on both sides. */
export function mergeById(local=[],remote=[],prefer='local'){
  const out=new Map();
  const [a,b]=prefer==='local'?[remote,local]:[local,remote];
  for(const x of Array.isArray(a)?a:[])if(x&&x.id!=null)out.set(x.id,x);
  for(const x of Array.isArray(b)?b:[])if(x&&x.id!=null)out.set(x.id,x);
  return [...out.values()];
}
/** Merge cloud app state into local state when local has unsynced (dirty) changes: nothing local is lost. */
export function mergeAppState(local={},remote={}){
  const m=Object.assign({},remote,local);
  m.cards=mergeById(local.cards,remote.cards,'local');
  m.banks=mergeById(local.banks,remote.banks,'local');
  m.transactions=mergeTransactions(remote.transactions||[],local.transactions||[]);
  return m;
}
/** Safe status label from connectivity + queue state. */
export function syncState({online,dirty,failures,lastSync}){
  if(!online)return dirty?'offline-pending':'offline';
  if(failures>0)return 'retrying';
  if(dirty)return 'pending';
  return lastSync?'synced':'idle';
}
/** True only for a genuinely expired/missing session. permission-denied (rules) and network errors are NOT auth errors. */
export const isAuthError=e=>/^(unauthenticated|auth\/(user-token-expired|user-disabled|user-not-found|requires-recent-login|invalid-user-token))$/i.test(String((e&&e.code)||''));
