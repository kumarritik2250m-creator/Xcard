// Financial ledger: exact integer-minor-unit arithmetic, one authoritative rule for what counts, reports, duplicates.
export const toMinor=x=>Math.round((Number(x)||0)*100);
export const fromMinor=m=>m/100;
/** Every transaction counts immediately; only failed/reversed are excluded. */
export const counts=t=>t.status!=='failed'&&t.status!=='reversed';
export const isPending=()=>false;
const empty=()=>({income:0,expense:0,net:0,pendingCount:0,pendingAmount:0,count:0});
function fold(rows){
  const a={income:0,expense:0,pc:0,pa:0,n:0};
  for(const t of rows||[]){
    const m=toMinor(t.amount);
    if(counts(t)){a.n++;if(t.direction==='income')a.income+=m;else a.expense+=m}
    else if(isPending(t)){a.pc++;a.pa+=t.direction==='income'?m:-m}
  }
  return {income:fromMinor(a.income),expense:fromMinor(a.expense),net:fromMinor(a.income-a.expense),pendingCount:a.pc,pendingAmount:fromMinor(a.pa),count:a.n};
}
export const accountGroupKey=t=>(t&&t.accountRefType&&t.accountRefType!=='unlinked'&&t.accountRefId)?(t.accountRefType+':'+t.accountRefId):(t.account||t.paymentMethod||'Unassigned');
export function summary(rows=[],{from=0,to=Infinity,account}={}){
  return fold(rows.filter(t=>{const ts=Number(t.timestamp)||0;return ts>=from&&ts<to&&(account==null||accountGroupKey(t)===account)}));
}
export function byAccount(rows=[]){
  const g={};
  for(const t of rows){const k=accountGroupKey(t);(g[k]=g[k]||[]).push(t)}
  return Object.keys(g).sort().map(k=>({account:k,...fold(g[k])}));
}
const keyOf={month:d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'),year:d=>String(d.getFullYear())};
export function report(rows=[],period='month'){
  const g={};
  for(const t of rows){const k=keyOf[period](new Date(Number(t.timestamp)||0));(g[k]=g[k]||[]).push(t)}
  return Object.keys(g).sort().reverse().map(k=>({period:k,...fold(g[k])}));
}
/** Compare a manually entered balance with the transaction-derived movement. Never overwrites either. */
export function reconcile(manualBalance,rows=[],sinceTs=0){
  const s=summary(rows,{from:sinceTs});
  return {manual:Number(manualBalance)||0,derivedNet:s.net,expected:fromMinor(toMinor(manualBalance)+toMinor(s.net)),pending:s.pendingCount};
}
/** Same payment seen twice (e.g. notification + SMS): same reference, or same amount/direction/payee within 5 minutes. */
export function isDuplicate(a,b){
  if(!a||!b||a===b)return false;
  const ra=String(a.reference||'').toLowerCase(),rb=String(b.reference||'').toLowerCase();
  if(ra&&rb)return ra===rb;
  if(toMinor(a.amount)!==toMinor(b.amount)||a.direction!==b.direction)return false;
  if(Math.abs((a.timestamp||0)-(b.timestamp||0))>300000)return false;
  const na=String(a.counterparty||'').toLowerCase().replace(/\W/g,''),nb=String(b.counterparty||'').toLowerCase().replace(/\W/g,'');
  return !na||!nb||na.indexOf(nb)>-1||nb.indexOf(na)>-1;
}
export function findDuplicates(rows=[]){
  const out=[];
  for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++)if(isDuplicate(rows[i],rows[j]))out.push([rows[i].id,rows[j].id]);
  return out;
}
/** Idempotent state transitions. A confirmed transaction is never re-confirmed; terminal states stay put. */
export function transition(t,next,now=Date.now()){
  const ok={detected:['confirmed','failed','reversed'],pending:['confirmed','failed','reversed'],confirmed:['reversed'],failed:[],reversed:[]};
  if(t.status===next)return false;
  if(!(ok[t.status||'confirmed']||[]).includes(next))return false;
  t.status=next;if(next==='confirmed')t.verifiedAt=now;if(next==='reversed')t.reversedAt=now;return true;
}
