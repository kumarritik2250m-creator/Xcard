const csvCell=value=>'"'+String(value==null?'':value).replace(/"/g,'""')+'"';
const amount=value=>(Number(value)||0).toFixed(2);
const stamp=t=>Number(t.timestamp)||Date.parse(t.date||'')||0;
function totals(rows){return (rows||[]).reduce((out,t)=>{const n=Math.abs(Number(t.amount)||0);if(t.direction==='income')out.income+=n;else out.expense+=n;return out},{income:0,expense:0})}
export function csvStatement(rows=[],period={}){
 const head=['Date','Direction','Amount INR','Counterparty','Category','Account last 4','Reference','Source'];
 const body=(rows||[]).map(t=>{const d=new Date(stamp(t));return[d.toISOString(),t.direction,amount(t.amount),t.counterparty||'',t.category||'Other',String(t.accountHint||t.last4||t.account||'').replace(/\D/g,'').slice(-4),t.reference||'',t.source||'manual']});
 return '\uFEFF'+[head,...body].map(row=>row.map(csvCell).join(',')).join('\r\n');
}
function pdfText(value){return String(value==null?'':value).normalize('NFKD').replace(/[^\x20-\x7E]/g,'').replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)')}
function sanitizePlain(value){return String(value==null?'':value).normalize('NFKD').replace(/[^\x20-\x7E]/g,'').replace(/\s+/g,' ').trim()}
// Approximate Helvetica advance widths (fraction of font size) for accurate ASCII right-alignment and clipping.
function textWidth(str,size,bold=false){
 const s=sanitizePlain(str);let w=0;
 for(let i=0;i<s.length;i++){
  const ch=s[i];
  if("ilI.,:;!|'` ".includes(ch))w+=0.26;
  else if("jtfr()[]{}-/".includes(ch))w+=0.34;
  else if("mwMW@%".includes(ch))w+=0.86;
  else if(ch>='0'&&ch<='9')w+=0.556;
  else if(ch>='A'&&ch<='Z')w+=0.66;
  else w+=0.52;
 }
 return w*size*(bold?1.04:1);
}
function truncateToWidth(str,maxW,size,bold=false){
 const s=sanitizePlain(str);
 if(textWidth(s,size,bold)<=maxW)return s;
 let out=s;
 while(out.length>0&&textWidth(out+'...',size,bold)>maxW)out=out.slice(0,-1);
 return out.trimEnd()+'...';
}
function fmtINR(val){
 const n=Math.abs(Number(val)||0);
 try{return 'INR '+n.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}
 catch(e){return 'INR '+n.toFixed(2)}
}
function fmtPeriodDate(iso){
 const s=String(iso||'').trim();
 const m=s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
 if(!m)return sanitizePlain(s);
 const d=new Date(Number(m[1]),Number(m[2])-1,Number(m[3]));
 if(!Number.isFinite(d.getTime()))return sanitizePlain(s);
 try{return d.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})}
 catch(e){return s}
}
function maskedLast4(raw){
 const d=String(raw||'').replace(/\D/g,'');
 return d.length>=4?d.slice(-4):'';
}
function formatAccountCol(t,state){
 if(t&&t.accountRefType==='bank'&&t.accountRefId&&state&&Array.isArray(state.banks)){
  const b=state.banks.find(x=>x&&x.id===t.accountRefId);
  if(b){const l4=maskedLast4(b.last4||b.acc);return sanitizePlain(b.bank||'Bank')+(l4?' **** '+l4:'')}
 }
 if(t&&t.accountRefType==='card'&&t.accountRefId&&state&&Array.isArray(state.cards)){
  const c=state.cards.find(x=>x&&x.id===t.accountRefId);
  if(c){const l4=maskedLast4(c.last4||c.num);return sanitizePlain([c.brand,c.type].filter(Boolean).join(' ')||'Card')+(l4?' **** '+l4:'')}
 }
 const l4=maskedLast4(t&&(t.accountHint||t.last4||t.account));
 const bank=sanitizePlain(t&&t.bankName||'');
 if(bank&&l4)return bank+' **** '+l4;
 if(l4)return '**** '+l4;
 if(bank)return bank;
 return sanitizePlain(t&&t.paymentMethod||'Unlinked');
}
function formatSourceCol(t){
 if(t&&Array.isArray(t.sources)&&t.sources.length>1)return t.sources.map(sanitizePlain).filter(Boolean).join(' + ');
 const src=String(t&&t.source||'').toLowerCase();
 if(src==='gmail')return 'Gmail';
 if(src==='sms')return 'SMS';
 if(src==='manual'||!src)return 'Manual';
 const app=sanitizePlain(t&&t.sourceApp||'');
 return app&&!app.includes('.')?app:'Notification';
}
function resolveExportMeta(period={}){
 const win=typeof window!=='undefined'?window:null;
 const state=period.state||(win&&win.XApp&&typeof win.XApp.get==='function'?win.XApp.get():null);
 const u=period.user||(win&&win.XN&&typeof win.XN.user==='function'?win.XN.user():null);
 const rawHolder=period.accountHolder!=null?period.accountHolder:(state&&state.name&&state.name!=='Xcard User'?state.name:(u&&u.name)||'');
 const rawEmail=period.email!=null?period.email:((u&&u.email)||'');
 const activeCards=period.activeCards!=null?Number(period.activeCards):(state&&Array.isArray(state.cards)?state.cards.filter(c=>c&&!c.frozen).length:0);
 const linkedBanks=period.linkedBanks!=null?Number(period.linkedBanks):(state&&Array.isArray(state.banks)?state.banks.length:0);
 const holder=sanitizePlain(rawHolder)||'--';
 const email=sanitizePlain(rawEmail)||'--';
 const fromLabel=period.from?fmtPeriodDate(period.from):'';
 const toLabel=period.to?fmtPeriodDate(period.to):'';
 const periodLabel=(fromLabel&&toLabel)?(fromLabel+' - '+toLabel):(fromLabel||toLabel||'All recorded dates');
 return {state,holder,email,activeCards:Number.isFinite(activeCards)?Math.max(0,Math.floor(activeCards)):0,linkedBanks:Number.isFinite(linkedBanks)?Math.max(0,Math.floor(linkedBanks)):0,periodLabel};
}
function pdfNum(n){return Number(n).toFixed(2)}
function roundRectPath(x,y,w,h,r){
 const k=0.5522847498*r;
 return [
  pdfNum(x+r)+' '+pdfNum(y)+' m',
  pdfNum(x+w-r)+' '+pdfNum(y)+' l',
  pdfNum(x+w-r+k)+' '+pdfNum(y)+' '+pdfNum(x+w)+' '+pdfNum(y+r-k)+' '+pdfNum(x+w)+' '+pdfNum(y+r)+' c',
  pdfNum(x+w)+' '+pdfNum(y+h-r)+' l',
  pdfNum(x+w)+' '+pdfNum(y+h-r+k)+' '+pdfNum(x+w-r+k)+' '+pdfNum(y+h)+' '+pdfNum(x+w-r)+' '+pdfNum(y+h)+' c',
  pdfNum(x+r)+' '+pdfNum(y+h)+' l',
  pdfNum(x+r-k)+' '+pdfNum(y+h)+' '+pdfNum(x)+' '+pdfNum(y+h-r+k)+' '+pdfNum(x)+' '+pdfNum(y+h-r)+' c',
  pdfNum(x)+' '+pdfNum(y+r)+' l',
  pdfNum(x)+' '+pdfNum(y+r-k)+' '+pdfNum(x+r-k)+' '+pdfNum(y)+' '+pdfNum(x+r)+' '+pdfNum(y)+' c h'
 ].join(' ');
}
// Vector Xcard mark matching index.html <symbol id="mark" viewBox="0 0 64 48">.
function xcardLogoOps(x,y,targetW){
 const s=targetW/64;
 const px=vx=>pdfNum(x+vx*s);
 const py=vy=>pdfNum(y+(48-vy)*s);
 const poly=pts=>pts.map(([a,b],i)=>px(a)+' '+py(b)+(i===0?' m':' l')).join(' ')+' h f';
 return [
  'q',
  '0.043 0.043 0.051 rg',
  poly([[1,3],[22,3],[31,20],[22,20.5],[12,17]]),
  '0.16 0.16 0.19 rg',
  poly([[63,3],[42,3],[33,20],[42,20.5],[52,17]]),
  '0.32 0.33 0.38 rg',
  poly([[22,44],[1,44],[14,20],[26,23]]),
  poly([[42,44],[63,44],[50,20],[38,23]]),
  '0.043 0.043 0.051 rg',
  poly([[26,23],[32,15],[38,23],[32,32]]),
  'Q'
 ].join('\n');
}
export function pdfStatement(rows=[],period={}){
 const PAGE_W=595,PAGE_H=842,L=44,R=551,CW=R-L;
 const MIN_Y=64,HEADER_H=24,ROW_H=34;
 const t=totals(rows);
 const meta=resolveExportMeta(period);
 const sorted=(Array.isArray(rows)?rows:[]).slice().sort((a,b)=>stamp(b)-stamp(a));
 const genDate=(()=>{
  if(period.generatedAt){
   const d=new Date(period.generatedAt);
   if(Number.isFinite(d.getTime()))return d.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});
  }
  return new Date().toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});
 })();

 // Column layout inside [L..R] (507 pt)
 const colDateX=L+8,colDateW=86;
 const colDescX=L+100,colDescW=206;
 const colAcctX=L+312,colAcctW=102;
 const colAmtRight=R-8,colAmtW=82;

 const p1TableTop=578;
 const contTableTop=748;
 const p1Cap=Math.max(1,Math.floor((p1TableTop-HEADER_H-MIN_Y)/ROW_H));
 const contCap=Math.max(1,Math.floor((contTableTop-HEADER_H-MIN_Y)/ROW_H));

 const pageSlices=[];
 if(sorted.length===0){
  pageSlices.push([]);
 }else{
  pageSlices.push(sorted.slice(0,p1Cap));
  let idx=p1Cap;
  while(idx<sorted.length){
   pageSlices.push(sorted.slice(idx,idx+contCap));
   idx+=contCap;
  }
 }
 const totalPages=pageSlices.length;

 const txt=(x,y,size,font,color,str)=>'BT /'+font+' '+pdfNum(size)+' Tf '+color+' rg '+pdfNum(x)+' '+pdfNum(y)+' Td ('+pdfText(str)+') Tj ET';
 const txtR=(rightX,y,size,font,color,str)=>{
  const s=sanitizePlain(str);
  const w=textWidth(s,size,font==='F2');
  return txt(rightX-w,y,size,font,color,s);
 };
 const hline=(x1,x2,y,w=0.6,c='0.898 0.906 0.922')=>'q '+pdfNum(w)+' w '+c+' RG '+pdfNum(x1)+' '+pdfNum(y)+' m '+pdfNum(x2)+' '+pdfNum(y)+' l S Q';
 const vline=(x,y1,y2,w=0.6,c='0.898 0.906 0.922')=>'q '+pdfNum(w)+' w '+c+' RG '+pdfNum(x)+' '+pdfNum(y1)+' m '+pdfNum(x)+' '+pdfNum(y2)+' l S Q';
 const fillRect=(x,y,w,h,c)=>'q '+c+' rg '+pdfNum(x)+' '+pdfNum(y)+' '+pdfNum(w)+' '+pdfNum(h)+' re f Q';
 const strokeRect=(x,y,w,h,c='0.898 0.906 0.922',lw=0.6)=>'q '+pdfNum(lw)+' w '+c+' RG '+pdfNum(x)+' '+pdfNum(y)+' '+pdfNum(w)+' '+pdfNum(h)+' re S Q';
 const pill=(rightX,y,h,label)=>{
  const s=sanitizePlain(label),fs=7.2;
  const tw=textWidth(s,fs,true);
  const pw=tw+22,px=rightX-pw;
  return [
   'q 0.925 0.992 0.961 rg 0.655 0.953 0.816 RG 0.6 w '+roundRectPath(px,y,pw,h,h/2)+' B Q',
   'q 0.063 0.725 0.506 rg '+roundRectPath(px+8,y+h/2-2.2,4.4,4.4,2.2)+' f Q',
   txt(px+16,y+h/2-2.5,fs,'F2','0.024 0.373 0.275',s)
  ].join('\n');
 };

 const drawTableHeader=topY=>[
  fillRect(L,topY-HEADER_H,CW,HEADER_H,'0.973 0.976 0.984'),
  hline(L,R,topY,0.7,'0.824 0.835 0.867'),
  hline(L,R,topY-HEADER_H,0.7,'0.824 0.835 0.867'),
  txt(colDateX,topY-15,7.2,'F2','0.294 0.333 0.388','DATE & TIME'),
  txt(colDescX,topY-15,7.2,'F2','0.294 0.333 0.388','DESCRIPTION & SOURCE'),
  txt(colAcctX,topY-15,7.2,'F2','0.294 0.333 0.388','ACCOUNT'),
  txtR(colAmtRight,topY-15,7.2,'F2','0.294 0.333 0.388','AMOUNT')
 ].join('\n');

 const drawFooter=pageNo=>[
  hline(L,R,46,0.6,'0.898 0.906 0.922'),
  txt(L,32,6.8,'F1','0.420 0.447 0.502','Generated locally by Xcard. Sensitive account and card numbers are masked for privacy.'),
  txtR(R,32,7.2,'F2','0.294 0.333 0.388','Page '+pageNo+' of '+totalPages)
 ].join('\n');

 const objects=[],pageRefs=[],fontId=3+pageSlices.length*2,fontBoldId=fontId+1;
 objects[1]='<< /Type /Catalog /Pages 2 0 R >>';
 pageSlices.forEach((_,i)=>pageRefs.push((3+i*2)+' 0 R'));
 objects[2]='<< /Type /Pages /Kids ['+pageRefs.join(' ')+'] /Count '+totalPages+' >>';

 pageSlices.forEach((slice,pageIdx)=>{
  const ops=[];
  const pageNo=pageIdx+1;
  // Pure white A4 page background
  ops.push(fillRect(0,0,PAGE_W,PAGE_H,'1 1 1'));

  let tableTop;
  if(pageIdx===0){
   // Header strip
   ops.push(xcardLogoOps(L,773,26));
   ops.push(txt(L+33,777,15.5,'F2','0.043 0.043 0.051','Xcard'));
   ops.push(txt(L,754,12.5,'F2','0.043 0.043 0.051','Account & Card Statement'));
   ops.push(txt(L,740,8.2,'F1','0.420 0.447 0.502','Statement Period: '+meta.periodLabel));
   ops.push(pill(R,772,18,'Encrypted Export'));
   ops.push(txtR(R,756,7.2,'F1','0.420 0.447 0.502','Exported: '+genDate));
   ops.push(hline(L,R,728,0.8,'0.855 0.867 0.894'));

   // Account info block
   const infoY=674,infoH=42;
   ops.push('q 1 1 1 rg 0.898 0.906 0.922 RG 0.6 w '+roundRectPath(L,infoY,CW,infoH,6)+' B Q');
   const midX=L+CW*0.5;
   ops.push(vline(midX,infoY+8,infoY+infoH-8,0.6,'0.898 0.906 0.922'));
   ops.push(txt(L+14,infoY+26,6.5,'F2','0.420 0.447 0.502','ACCOUNT HOLDER'));
   ops.push(txt(L+14,infoY+11,10,'F2','0.043 0.043 0.051',truncateToWidth(meta.holder,CW*0.5-28,10,true)));
   ops.push(txt(midX+14,infoY+26,6.5,'F2','0.420 0.447 0.502','EMAIL'));
   ops.push(txt(midX+14,infoY+11,9.5,'F1','0.043 0.043 0.051',truncateToWidth(meta.email,CW*0.5-28,9.5,false)));

   // 3-column summary metric strip
   const sumY=606,sumH=56,colW=CW/3;
   ops.push('q 0.973 0.976 0.984 rg 0.898 0.906 0.922 RG 0.6 w '+roundRectPath(L,sumY,CW,sumH,6)+' B Q');
   ops.push(vline(L+colW,sumY+9,sumY+sumH-9,0.6,'0.855 0.867 0.894'));
   ops.push(vline(L+colW*2,sumY+9,sumY+sumH-9,0.6,'0.855 0.867 0.894'));

   const debitStr=fmtINR(t.expense);
   ops.push(txt(L+14,sumY+38,6.5,'F2','0.420 0.447 0.502','TOTAL DEBITS'));
   ops.push(txt(L+14,sumY+19,12.5,'F2','0.043 0.043 0.051',truncateToWidth(debitStr,colW-24,12.5,true)));
   ops.push(txt(L+14,sumY+8,6.6,'F1','0.420 0.447 0.502',sorted.length+' transaction'+(sorted.length===1?'':'s')+' in period'));

   ops.push(txt(L+colW+14,sumY+38,6.5,'F2','0.420 0.447 0.502','ACTIVE CARDS'));
   ops.push(txt(L+colW+14,sumY+19,14,'F2','0.043 0.043 0.051',String(meta.activeCards)));
   ops.push(txt(L+colW+14,sumY+8,6.6,'F1','0.420 0.447 0.502','Saved active cards'));

   ops.push(txt(L+colW*2+14,sumY+38,6.5,'F2','0.420 0.447 0.502','LINKED BANKS'));
   ops.push(txt(L+colW*2+14,sumY+19,14,'F2','0.043 0.043 0.051',String(meta.linkedBanks)));
   ops.push(txt(L+colW*2+14,sumY+8,6.6,'F1','0.420 0.447 0.502','Saved bank accounts'));

   // Ledger section heading
   ops.push(txt(L,585,7.2,'F2','0.294 0.333 0.388','TRANSACTION LEDGER'));
   ops.push(txtR(R,585,7.2,'F1','0.420 0.447 0.502',sorted.length+(sorted.length===1?' entry':' entries')));
   tableTop=p1TableTop;
  }else{
   // Clean continuation header strip
   ops.push(xcardLogoOps(L,779,20));
   ops.push(txt(L+26,782,11.5,'F2','0.043 0.043 0.051','Xcard'));
   ops.push(txt(L+68,782,9.5,'F1','0.420 0.447 0.502','|  Account & Card Statement (Continued)'));
   ops.push(txt(L,764,7.8,'F1','0.420 0.447 0.502','Statement Period: '+meta.periodLabel));
   ops.push(pill(R,777,16,'Encrypted Export'));
   ops.push(hline(L,R,756,0.7,'0.855 0.867 0.894'));
   tableTop=contTableTop;
  }

  ops.push(drawTableHeader(tableTop));
  let curY=tableTop-HEADER_H;

  if(slice.length===0){
   ops.push(strokeRect(L,curY-54,CW,54,'0.898 0.906 0.922',0.6));
   const emptyMsg='No transactions in this statement period.';
   const ew=textWidth(emptyMsg,9,false);
   ops.push(txt(L+(CW-ew)/2,curY-30,9,'F1','0.420 0.447 0.502',emptyMsg));
  }else{
   slice.forEach(x=>{
    const d=new Date(stamp(x));
    const hasDate=Number.isFinite(d.getTime())&&d.getTime()>0;
    const dateLine=hasDate?d.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}):'--';
    const timeLine=hasDate?d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',hour12:true}):'';
    const incoming=x&&x.direction==='income';
    const descMain=sanitizePlain(x&&(x.counterparty||x.category)||'Transaction');
    const srcLabel=formatSourceCol(x);
    const catLabel=sanitizePlain(x&&x.category||'Other');
    const refPart=(x&&x.reference&&/^[A-Za-z0-9]{6,28}$/.test(String(x.reference)))?(' | Ref '+String(x.reference)):'';
    const descSub=catLabel+' | '+srcLabel+refPart;
    const acctText=formatAccountCol(x,meta.state);
    const amtText=(incoming?'+':'-')+fmtINR(x&&x.amount);
    const amtColor=incoming?'0.059 0.478 0.286':'0.043 0.043 0.051';

    ops.push(txt(colDateX,curY-13.5,8,'F2','0.043 0.043 0.051',truncateToWidth(dateLine,colDateW,8,true)));
    if(timeLine)ops.push(txt(colDateX,curY-24.5,7.2,'F1','0.420 0.447 0.502',truncateToWidth(timeLine,colDateW,7.2,false)));

    ops.push(txt(colDescX,curY-13.5,8.2,'F2','0.043 0.043 0.051',truncateToWidth(descMain,colDescW,8.2,true)));
    ops.push(txt(colDescX,curY-24.5,7,'F1','0.420 0.447 0.502',truncateToWidth(descSub,colDescW,7,false)));

    ops.push(txt(colAcctX,curY-18.5,7.6,'F1','0.294 0.333 0.388',truncateToWidth(acctText,colAcctW,7.6,false)));
    ops.push(txtR(colAmtRight,curY-18.5,8.3,'F2',amtColor,truncateToWidth(amtText,colAmtW,8.3,true)));

    curY-=ROW_H;
    ops.push(hline(L,R,curY,0.5,'0.914 0.922 0.937'));
   });
  }

  ops.push(drawFooter(pageNo));
  const stream=ops.join('\n');
  const id=3+pageIdx*2;
  objects[id]='<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+PAGE_W+' '+PAGE_H+'] /Resources << /Font << /F1 '+fontId+' 0 R /F2 '+fontBoldId+' 0 R >> >> /Contents '+(id+1)+' 0 R >>';
  objects[id+1]='<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream';
 });

 objects[fontId]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
 objects[fontBoldId]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>';

 let out='%PDF-1.4\n';
 const offsets=[0];
 for(let i=1;i<objects.length;i++){
  offsets[i]=out.length;
  out+=i+' 0 obj\n'+objects[i]+'\nendobj\n';
 }
 const xref=out.length;
 out+='xref\n0 '+objects.length+'\n0000000000 65535 f \n';
 for(let i=1;i<objects.length;i++){
  out+=String(offsets[i]).padStart(10,'0')+' 00000 n \n';
 }
 out+='trailer\n<< /Size '+objects.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';
 return out;
}
if(typeof window!=='undefined')window.XReport={csvStatement,pdfStatement};
