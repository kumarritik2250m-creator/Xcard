const icon='<span class="xora-brain-icon"><img src="./xora-brain.png" alt="" draggable="false" onerror="this.style.display=\'none\'"></span>';
const ICON={
  copy:'<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  like:'<path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/>',
  retry:'<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  pen:'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  x:'<path d="M18 6 6 18M6 6l12 12"/>',
  up:'<path d="M12 19V5"/><path d="m5 12 7-7 7 7"/>',
  rupee:'<path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  chart:'<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/>',
  card:'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>'
};
const svg=(n,s=18)=>'<svg width="'+s+'" height="'+s+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ICON[n]+'</svg>';
const CAT_COLORS=['#1d6ef5','#0ea5e9','#6366f1','#94a3b8','#14b8a6','#f59e0b'];
const css=String.raw`
#xora-fab{position:fixed;z-index:9000;right:calc(max(0px,(100vw - 430px)/2) + 88px);bottom:21px;width:52px;height:52px;border-radius:50%;display:grid;place-items:center;background:linear-gradient(145deg,#f1f6ff,#dce9ff);box-shadow:0 8px 24px #3154e84d,inset 0 0 0 1px #fff;border:0;padding:0}
#xora-fab[hidden]{display:none!important}
#xora-fab .xora-brain-icon{width:40px;height:40px;display:grid;place-items:center}
.xora-brain-icon img{width:100%;height:100%;object-fit:contain}
.nav .pill{margin-right:62px}
#xora-layer{--ink:#0a0a0a;--ink2:#666;--ink3:#8e8e93;--soft:#f7f7f8;--soft2:#efefef;--hair:rgba(10,10,10,.08);--accent:#1d6ef5;position:fixed;inset:0;z-index:10000;background:#fff;display:flex;justify-content:center;font-family:Inter,-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',sans-serif;-webkit-font-smoothing:antialiased;color:var(--ink)}
#xora-layer *{box-sizing:border-box;font-family:inherit;-webkit-tap-highlight-color:transparent}
#xora-panel{width:100%;max-width:480px;height:100%;display:flex;flex-direction:column;position:relative;overflow:hidden;background:#fff}
.xo-head{position:sticky;top:0;z-index:20;flex:none;padding:calc(12px + env(safe-area-inset-top,0px)) 16px 12px;background:rgba(255,255,255,.82);backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);border-bottom:1px solid var(--hair);display:flex;align-items:center;justify-content:space-between}
.xo-brand{display:flex;align-items:center;gap:10px}
.xo-mark{width:30px;height:30px;border-radius:9px;background:linear-gradient(145deg,#eff6ff,#dbeafe);display:grid;place-items:center;flex:none}
.xo-mark .xora-brain-icon{width:24px;height:24px}
.xo-title{font-size:16px;font-weight:600;letter-spacing:-.025em}
.xo-online{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:500;color:var(--ink2);margin-left:8px}
.xo-online i{width:7px;height:7px;border-radius:50%;background:#10b981}
.xo-acts{display:flex;gap:4px}
.xo-ib{width:36px;height:36px;border-radius:99px;border:0;background:transparent;color:var(--ink2);display:grid;place-items:center;cursor:pointer;padding:0}
.xo-ib:active{background:var(--soft2);transform:scale(.95)}
.xo-thread{flex:1;min-height:0;overflow-y:auto;padding:20px 20px 190px;display:flex;flex-direction:column;gap:28px;overscroll-behavior:contain}
.xo-thread::-webkit-scrollbar{width:0;height:0}
@keyframes xoUp{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.xo-welcome{margin:auto 0;padding:24px 0 12px;display:flex;flex-direction:column;align-items:center;text-align:center;gap:24px;animation:xoUp .28s ease-out}
.xo-welcome h2{margin:0;font-size:28px;font-weight:600;letter-spacing:-.03em;line-height:1.15}
.xo-grid{width:100%;display:grid;grid-template-columns:repeat(2,1fr);gap:10px}
.xo-card{border:0;background:var(--soft);border-radius:16px;padding:14px;text-align:left;cursor:pointer;display:flex;flex-direction:column;gap:10px}
.xo-card:active{transform:scale(.97);background:var(--soft2)}
.xo-card svg{color:var(--accent)}
.xo-card span{font-size:13.5px;font-weight:500;line-height:1.35;letter-spacing:-.01em;color:var(--ink)}
.xo-user{align-self:flex-end;max-width:82%;background:var(--soft);padding:11px 16px;border-radius:20px;font-size:15px;font-weight:450;line-height:1.45;letter-spacing:-.01em;animation:xoUp .2s ease-out;overflow-wrap:anywhere}
.xo-ai{align-self:flex-start;width:100%;display:flex;flex-direction:column;gap:16px;animation:xoUp .26s ease-out}
.xo-prose{margin:0;font-size:15px;line-height:1.6;letter-spacing:-.008em}
.xo-prose strong{font-weight:600}
.xo-note{margin:0;font-size:12.5px;line-height:1.5;color:var(--ink2)}
.xo-kpi{padding:14px 0;border-top:1px solid var(--hair);border-bottom:1px solid var(--hair);display:flex;align-items:baseline;justify-content:space-between;gap:12px;font-variant-numeric:tabular-nums}
.xo-kpi b{font-size:28px;font-weight:600;letter-spacing:-.03em;line-height:1.1}
.xo-kpi span{font-size:13px;font-weight:500;color:var(--ink2)}
.xo-cats{display:flex;flex-direction:column;gap:14px}
.xo-bar{width:100%;height:6px;border-radius:99px;overflow:hidden;display:flex;gap:2px}
.xo-bar div{height:100%;border-radius:99px}
.xo-catl{display:flex;flex-direction:column;gap:10px}
.xo-cat{display:flex;align-items:center;justify-content:space-between;font-size:14px;font-variant-numeric:tabular-nums}
.xo-cat>span{display:flex;align-items:center;gap:9px;font-weight:500}
.xo-cat i{width:8px;height:8px;border-radius:50%;flex:none}
.xo-cat div{display:flex;gap:10px;align-items:center}
.xo-cat small{font-size:12.5px;color:var(--ink3);min-width:32px;text-align:right}
.xo-cat b{font-weight:500;min-width:78px;text-align:right}
.xo-ledger{display:flex;flex-direction:column;border-top:1px solid var(--hair)}
.xo-row{display:flex;align-items:center;justify-content:space-between;padding:12px 0;border-bottom:1px solid var(--hair);gap:12px}
.xo-row>div{min-width:0}
.xo-row b{display:block;font-size:14.5px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.xo-row small{display:block;font-size:12.5px;color:var(--ink2);margin-top:2px}
.xo-row em{font-style:normal;font-size:14.5px;font-weight:500;white-space:nowrap;font-variant-numeric:tabular-nums}
.xo-row.in em{color:#059669}
.xo-acts2{display:flex;align-items:center;gap:2px;margin-top:-6px}
.xo-ab{width:32px;height:32px;border:0;border-radius:99px;background:transparent;color:var(--ink3);display:grid;place-items:center;cursor:pointer;padding:0}
.xo-ab:active{background:var(--soft)}
.xo-ab.on{color:var(--accent);background:rgba(29,110,245,.09)}
.xo-err{align-self:flex-start;width:100%;background:#fef2f2;border:1px solid rgba(220,38,38,.14);border-radius:16px;padding:12px 14px;display:flex;align-items:center;justify-content:space-between;gap:12px;animation:xoUp .2s ease-out}
.xo-err p{margin:0;font-size:13.5px;line-height:1.4;color:#991b1b;font-weight:500;overflow-wrap:anywhere}
.xo-err small{display:block;margin-top:3px;font-size:12px;font-weight:400;opacity:.85}
.xo-retry{flex:none;border:1px solid rgba(153,27,27,.2);background:#fff;color:#991b1b;border-radius:99px;padding:6px 13px;font-size:12.5px;font-weight:600;cursor:pointer}
.xo-think{align-self:flex-start;display:inline-flex;align-items:center;gap:10px;padding:6px 0;animation:xoUp .2s ease-out}
.xo-dots{display:inline-flex;gap:4px}
.xo-dots span{width:5.5px;height:5.5px;border-radius:50%;background:var(--ink3);animation:xoDot 1.2s infinite ease-in-out}
.xo-dots span:nth-child(2){animation-delay:.15s}.xo-dots span:nth-child(3){animation-delay:.3s}
@keyframes xoDot{0%,80%,100%{opacity:.3;transform:none}40%{opacity:1;transform:translateY(-2px)}}
.xo-think em{font-style:normal;font-size:13.5px;font-weight:500;background:linear-gradient(90deg,#8e8e93,#0a0a0a 50%,#8e8e93);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:xoShim 1.6s infinite linear}
@keyframes xoShim{0%{background-position:200% 0}100%{background-position:-200% 0}}
.xo-dock{position:absolute;left:0;right:0;bottom:0;padding:16px 16px calc(14px + env(safe-area-inset-bottom,0px));background:linear-gradient(to top,rgba(255,255,255,.96) 65%,rgba(255,255,255,0));display:flex;flex-direction:column;gap:10px;pointer-events:none}
.xo-dock>*{pointer-events:auto}
.xo-chips{display:flex;gap:7px;overflow-x:auto;scrollbar-width:none;padding-bottom:2px}
.xo-chips::-webkit-scrollbar{display:none}
.xo-chip{flex:none;border:1px solid var(--hair);background:rgba(255,255,255,.88);backdrop-filter:blur(12px);color:var(--ink2);border-radius:99px;padding:7px 13px;font-size:12.5px;font-weight:500;cursor:pointer;white-space:nowrap}
.xo-chip:active{transform:scale(.96);background:var(--soft)}
.xo-pill{display:flex;align-items:center;gap:8px;padding:6px 6px 6px 18px;background:rgba(255,255,255,.92);backdrop-filter:blur(20px);border:1px solid rgba(10,10,10,.1);border-radius:99px;box-shadow:0 8px 28px rgba(0,0,0,.06),0 1px 3px rgba(0,0,0,.04)}
.xo-pill:focus-within{border-color:rgba(29,110,245,.45);box-shadow:0 10px 30px rgba(29,110,245,.1),0 1px 3px rgba(0,0,0,.04)}
.xo-pill input{flex:1;border:0;background:transparent;outline:0;font-size:15px;line-height:1.4;color:var(--ink);min-width:0}
.xo-pill input::placeholder{color:var(--ink3)}
.xo-send{width:38px;height:38px;border-radius:99px;border:0;background:var(--accent);color:#fff;display:grid;place-items:center;cursor:pointer;flex:none;padding:0}
.xo-send:active{transform:scale(.93)}.xo-send:disabled{opacity:.5}
.xo-toast{position:absolute;bottom:130px;left:50%;transform:translateX(-50%) translateY(8px);background:var(--ink);color:#fff;font-size:12.5px;font-weight:500;padding:7px 14px;border-radius:99px;opacity:0;pointer-events:none;transition:opacity .18s,transform .18s;z-index:30}
.xo-toast.show{opacity:1;transform:translateX(-50%)}
.xo-confirm{position:absolute;inset:0;z-index:40;background:rgba(8,12,22,.45);display:grid;place-items:center;padding:24px}
.xo-confirm>div{width:100%;max-width:340px;background:#fff;border-radius:20px;padding:20px;box-shadow:0 20px 60px rgba(0,0,0,.25)}
.xo-confirm h3{margin:0 0 6px;font-size:17px;font-weight:600;letter-spacing:-.02em}
.xo-confirm p{margin:0 0 16px;font-size:14px;line-height:1.5;color:var(--ink2)}
.xo-confirm .b{display:flex;gap:8px;justify-content:flex-end}
.xo-confirm button{border:0;border-radius:99px;padding:10px 18px;font-size:14px;font-weight:600;cursor:pointer}
.xo-confirm .no{background:var(--soft);color:var(--ink)}.xo-confirm .yes{background:var(--ink);color:#fff}
`;
let layer=null,history=[],busy=false,lastQuery='',toastTimer=0;
const $=s=>layer&&layer.querySelector(s);
const esc=x=>String(x).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const inl=x=>esc(x).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/\*/g,'');
function toast(m){const t=$('.xo-toast');if(!t)return;t.textContent=m;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),1600)}
function scrollLatest(){const b=$('.xo-thread');if(b)b.scrollTo({top:b.scrollHeight,behavior:'smooth'})}
// Turns Xora's plain-text answer into the editorial layout: prose, KPI rows, category bar and transaction ledger.
function formatReply(value){
  const out=[];let rows=[],cats=[];
  const flush=()=>{
    if(rows.length){out.push('<div class="xo-ledger">'+rows.join('')+'</div>');rows=[]}
    if(cats.length){
      const bar=cats.filter(c=>c.pct).map((c,i)=>'<div style="width:'+c.pct+'%;background:'+CAT_COLORS[i%CAT_COLORS.length]+'"></div>').join('');
      out.push('<div class="xo-cats">'+(bar?'<div class="xo-bar" aria-hidden="true">'+bar+'</div>':'')+'<div class="xo-catl">'+cats.map((c,i)=>'<div class="xo-cat"><span><i style="background:'+CAT_COLORS[i%CAT_COLORS.length]+'"></i>'+inl(c.name)+'</span><div>'+(c.pct?'<small>'+c.pct+'%</small>':'')+'<b>₹'+esc(c.amt)+'</b></div></div>').join('')+'</div></div>');cats=[]}
  };
  const SEP='\\s*[·|—]\\s*';
  const reA=new RegExp('^₹\\s?([\\d,]+(?:\\.\\d{1,2})?)'+SEP+'(Expense|Income)'+SEP+'([^·|—]+?)(?:'+SEP+'(.+))?$','i');
  const reB=new RegExp('^(.+?)'+SEP+'(Expense|Income)'+SEP+'(.+?)'+SEP+'₹?([\\d,]+(?:\\.\\d{1,2})?)$','i');
  const reC=new RegExp('^(.+?)'+SEP+'₹?([\\d,]+(?:\\.\\d{1,2})?)\\s*(?:\\((\\d{1,3})%\\))?$','i');
  const reT=/^(Total[^:]*|Net[^:]*|Income|Expenses?):?\s*(₹[\d,.]+.*)$/i;
  String(value||'').split(/\n+/).map(l=>l.trim()).filter(Boolean).forEach(l=>{
    const raw=l.replace(/^[*\-•]\s+/,'');
    let m=raw.match(reA),name,meta,amt,inc;
    if(m){inc=/income/i.test(m[2]);amt=m[1];name=m[3];meta=m[4]||m[2]}
    else if((m=raw.match(reB))){inc=/income/i.test(m[2]);name=m[1];meta=m[3];amt=m[4]}
    if(amt){if(cats.length)flush();rows.push('<div class="xo-row'+(inc?' in':'')+'"><div><b>'+inl(name)+'</b><small>'+inl(meta)+'</small></div><em>'+(inc?'+':'−')+'₹'+esc(amt)+'</em></div>');return}
    const c=raw.match(reC);
    if(c&&!reT.test(raw)){if(rows.length)flush();cats.push({name:c[1],amt:c[2],pct:c[3]?Math.min(100,+c[3]):0});return}
    flush();
    const t=raw.match(reT);
    if(t){out.push('<div class="xo-kpi"><b>'+inl(t[2])+'</b><span>'+inl(t[1])+'</span></div>');return}
    if(/^₹[\d,]+(?:\.\d{1,2})?$/.test(raw)){out.push('<div class="xo-kpi"><b>'+esc(raw)+'</b></div>');return}
    out.push(/unconfirmed|detected|pending/i.test(raw)&&raw.length<150?'<p class="xo-note">'+inl(raw)+'</p>':'<p class="xo-prose">'+inl(raw)+'</p>');
  });
  flush();return out.join('');
}
function addUser(t){const b=$('.xo-thread');if(!b)return;$('.xo-welcome')?.remove();const e=document.createElement('div');e.className='xo-user';e.textContent=String(t||'');b.appendChild(e);scrollLatest()}
function addAI(t){
  const b=$('.xo-thread');if(!b)return;
  const e=document.createElement('article');e.className='xo-ai';e.dataset.raw=String(t||'');
  e.innerHTML=formatReply(t)+'<div class="xo-acts2"><button class="xo-ab" data-a="copy" aria-label="Copy" title="Copy">'+svg('copy',15)+'</button><button class="xo-ab" data-a="like" aria-label="Helpful" title="Helpful">'+svg('like',15)+'</button><button class="xo-ab" data-a="retry" aria-label="Regenerate" title="Regenerate">'+svg('retry',15)+'</button></div>';
  b.appendChild(e);scrollLatest();
}
function context(){const s=window.XApp?.get?.()||{};return{currency:s.cur||'INR',transactions:(s.transactions||[]).slice(-40).map(t=>({id:t.id,amount:Number(t.amount)||0,direction:t.direction,status:t.status,category:t.category,counterparty:t.counterparty,date:t.date||t.timestamp,source:t.source})),cards:(s.cards||[]).map(c=>({id:c.id,brand:c.brand,last4:String(c.last4||c.num||'').slice(-4)})),banks:(s.banks||[]).map(b=>({id:b.id,bank:b.bank,last4:String(b.last4||b.acc||'').slice(-4)}))}}
function welcome(){
  const S=[['rupee','This month’s UPI total','Show this month UPI total'],['list','Recent transactions','Show my recent transactions'],['chart','Spending breakdown','Show my monthly spending breakdown'],['card','Card balances','Show my card summary']];
  return '<div class="xo-welcome"><h2>What can I help with?</h2><div class="xo-grid">'+S.map(s=>'<button type="button" class="xo-card" data-q="'+esc(s[2])+'">'+svg(s[0])+'<span>'+s[1]+'</span></button>').join('')+'</div></div>';
}
function open(){
  if(layer)return;
  const fab=document.querySelector('#xora-fab');if(fab)fab.hidden=true;
  layer=document.createElement('div');layer.id='xora-layer';
  const chips=[['UPI total','Show this month UPI total'],['Recent transactions','Show my recent transactions'],['Monthly spending','Show my monthly spending breakdown'],['Card summary','Show my card summary']];
  layer.innerHTML='<section id="xora-panel" role="dialog" aria-modal="true" aria-label="Xora AI"><header class="xo-head"><div class="xo-brand"><div class="xo-mark">'+icon+'</div><div><span class="xo-title">Xora</span><span class="xo-online"><i></i>Online</span></div></div><div class="xo-acts"><button type="button" class="xo-ib" id="xo-new" title="New chat" aria-label="New chat">'+svg('pen')+'</button><button type="button" class="xo-ib" id="xo-close" title="Close" aria-label="Close">'+svg('x',19)+'</button></div></header><main class="xo-thread" aria-live="polite">'+welcome()+'</main><footer class="xo-dock"><div class="xo-chips">'+chips.map(c=>'<button type="button" class="xo-chip" data-q="'+esc(c[1])+'">'+c[0]+'</button>').join('')+'</div><form class="xo-pill" id="xo-form"><input id="xo-input" placeholder="Ask Xora..." autocomplete="off" aria-label="Ask Xora"><button type="submit" class="xo-send" id="xo-send" aria-label="Send message">'+svg('up',17)+'</button></form></footer><div class="xo-toast"></div></section>';
  document.body.appendChild(layer);
  $('#xo-close').onclick=close;
  $('#xo-new').onclick=()=>{if(busy)return;history=[];$('.xo-thread').innerHTML=welcome()};
  layer.addEventListener('click',e=>{
    const q=e.target.closest('[data-q]');if(q){send(q.dataset.q);return}
    if(e.target.closest('[data-retry]')){send(lastQuery,{retry:true});return}
    const a=e.target.closest('[data-a]');if(!a)return;
    const msg=a.closest('.xo-ai');
    if(a.dataset.a==='copy')copyText(msg?.dataset.raw||'');
    else if(a.dataset.a==='like'){a.classList.toggle('on');toast(a.classList.contains('on')?'Marked helpful':'Feedback removed')}
    else send(lastQuery,{retry:true});
  });
  $('#xo-form').onsubmit=e=>{e.preventDefault();const i=$('#xo-input'),q=i.value.trim();if(q){i.value='';send(q)}};
}
function copyText(t){
  const done=()=>toast('Copied to clipboard'),fail=()=>toast('Unable to copy');
  if(navigator.clipboard?.writeText){navigator.clipboard.writeText(t).then(done,fail);return}
  const ta=document.createElement('textarea');ta.value=t;ta.style.cssText='position:fixed;opacity:0';document.body.appendChild(ta);ta.select();
  try{document.execCommand('copy');done()}catch(e){fail()}ta.remove();
}
function close(){layer?.remove();layer=null;history=[];busy=false;const fab=document.querySelector('#xora-fab');if(fab)fab.hidden=!!document.querySelector('.report-screen')||!document.querySelector('.nav')}
function tool(name,a){const s=window.XApp?.get?.();if(!s)throw Error('XCard data is not ready');const tx=s.transactions||[];const stamp=t=>{const n=Number(t.timestamp);if(Number.isFinite(n)&&n>0)return n;const d=Date.parse(t.date||'');return Number.isFinite(d)?d:0};if(name==='get_transactions'){let r=tx.filter(t=>(!a.status||t.status===a.status)&&(!a.direction||t.direction===a.direction)).sort((x,y)=>stamp(y)-stamp(x));return r.slice(0,30).map(t=>({date:t.date||t.timestamp,amount:t.amount,direction:t.direction,status:t.status||'confirmed',category:t.category,counterparty:t.counterparty,source:t.source}))}if(name==='get_cards')return(s.cards||[]).map(c=>({brand:c.brand,last4:String(c.last4||c.num||'').slice(-4),type:c.type}));if(name==='get_banks')return(s.banks||[]).map(b=>({bank:b.bank,last4:String(b.last4||b.acc||'').slice(-4)}));if(name==='report_summary'){const d=new Date(),r=tx.filter(t=>{const x=new Date(stamp(t));return x.getTime()>0&&x.getMonth()===d.getMonth()&&x.getFullYear()===d.getFullYear()&&(!t.status||t.status==='confirmed')});return r.reduce((o,t)=>{o[t.direction==='income'?'income':'expense']+=Number(t.amount)||0;return o},{income:0,expense:0,count:r.length})}if(name==='add_transaction'){const amount=Number(a.amount);if(!(amount>0)||!['income','expense'].includes(a.direction))throw Error('Invalid amount or transaction type');const item={id:'xora-'+Date.now(),amount,direction:a.direction,counterparty:String(a.counterparty||'Xora entry').slice(0,80),category:String(a.category||'Other').slice(0,40),note:String(a.note||'Added with Xora AI').slice(0,180),source:'manual',status:'confirmed',timestamp:Date.now()};s.transactions=[...tx,item];window.XApp.set(s);return{added:true,transaction:item}}throw Error('Unsupported Xora action')}
function confirmAdd(a){return new Promise(resolve=>{const d=document.createElement('div');d.className='xo-confirm';d.innerHTML='<div><h3>Confirm transaction</h3><p>Add ₹'+Number(a.amount||0).toLocaleString('en-IN')+' as '+esc(a.direction||'expense')+(a.counterparty?' · '+esc(a.counterparty):'')+'? This updates your XCard transaction list.</p><div class="b"><button class="no">Cancel</button><button class="yes">Allow</button></div></div>';$('#xora-panel').appendChild(d);d.querySelector('.no').onclick=()=>{d.remove();resolve(false)};d.querySelector('.yes').onclick=()=>{d.remove();resolve(true)}})}
async function send(message,options={}){
  if(busy||!message)return;
  lastQuery=message;busy=true;
  if(options.retry)layer?.querySelectorAll('.xo-err').forEach(e=>e.remove());else addUser(message);
  const box=$('.xo-thread'),think=document.createElement('div');
  think.className='xo-think';think.innerHTML='<div class="xo-dots" aria-hidden="true"><span></span><span></span><span></span></div><em>Thinking</em>';
  box?.appendChild(think);scrollLatest();
  const btn=$('#xo-send');if(btn)btn.disabled=true;
  try{
    let r=await window.XN?.xoraCall?.({message,history,context:context()});
    if(!r)throw Error('Xora service is not connected');
    let count=0;
    while(r.toolCall&&count++<4){
      const c=r.toolCall;let result;
      if(c.name==='add_transaction'){result=(await confirmAdd(c.args))?tool(c.name,c.args):{cancelled:true}}else result=tool(c.name,c.args);
      history=r.contents||history;
      r=await window.XN.xoraCall({toolResult:{name:c.name,response:result},history,context:context()});
    }
    think.remove();addAI(r.reply||'I could not prepare a response.');history=r.contents||history;
  }catch(e){
    think.remove();
    const el=document.createElement('div');el.className='xo-err';
    const detail=String(e?.message||'').slice(0,200);
    el.innerHTML='<p>Unable to reach Xora right now.'+(detail?'<small></small>':' Check your connection and try again.')+'</p><button type="button" class="xo-retry" data-retry>Retry</button>';
    if(detail)el.querySelector('small').textContent=detail;
    box?.appendChild(el);scrollLatest();
  }finally{busy=false;const b=$('#xo-send');if(b)b.disabled=false}
}
function mount(){if(document.querySelector('#xora-fab'))return;const b=document.createElement('button');b.id='xora-fab';b.type='button';b.setAttribute('aria-label','Open Xora AI');b.innerHTML=icon;b.onclick=open;document.body.appendChild(b)}
const font=document.createElement('link');font.rel='stylesheet';font.href='https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,400;14..32,500;14..32,600;14..32,700&display=swap';document.head.appendChild(font);
const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
const visibilityObserver=new MutationObserver(()=>{const fab=document.querySelector('#xora-fab');if(fab)fab.hidden=!!layer||!!document.querySelector('.report-screen')||!document.querySelector('.nav')});
visibilityObserver.observe(document.body,{childList:true,subtree:true});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
