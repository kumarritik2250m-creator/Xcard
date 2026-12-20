const csvCell=value=>'"'+String(value==null?'':value).replace(/"/g,'""')+'"';
const amount=value=>(Number(value)||0).toFixed(2);
const stamp=t=>{const n=Number(t.timestamp)||Date.parse(t.date||'')||0;return Number.isFinite(n)&&n>0?n:Date.now()};
function totals(rows){return (rows||[]).reduce((out,t)=>{const n=Math.abs(Number(t.amount)||0);if(t.direction==='income')out.income+=n;else out.expense+=n;return out},{income:0,expense:0})}
export function csvStatement(rows=[],period={}){
 const head=['Date','Direction','Amount INR','Counterparty','Category','Account last 4','Reference','Source','Status'];
 const body=(rows||[]).map(t=>{const d=new Date(stamp(t));return[d.toISOString(),t.direction,amount(t.amount),t.counterparty||'',t.category||'Other',String(t.accountHint||t.last4||t.account||'').replace(/\D/g,'').slice(-4),t.reference||'',t.source||'manual',t.status||'confirmed']});
 return '\uFEFF'+[head,...body].map(row=>row.map(csvCell).join(',')).join('\r\n');
}
function pdfText(value){return String(value).normalize('NFKD').replace(/[^\x20-\x7E]/g,'').replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)')}
export function pdfStatement(rows=[],period={}){
 const eligible=(rows||[]).filter(x=>!['detected','pending','failed','reversed'].includes(x.status));const t=totals(eligible),lines=['XCard Statement','Period: '+String(period.from||'')+' - '+String(period.to||''),'Net cash flow INR '+amount(t.income-t.expense),'Income INR '+amount(t.income)+' / Expenses INR '+amount(t.expense),'','DATE       TYPE   AMOUNT INR   CATEGORY / DESCRIPTION'];
 (rows||[]).slice().sort((a,b)=>stamp(a)-stamp(b)).forEach(x=>{const d=new Date(stamp(x));lines.push(d.toLocaleDateString('en-GB')+'  '+(x.direction==='income'?'IN':'OUT')+'  '+amount(x.amount)+'  '+(x.category||'Other')+' / '+(x.counterparty||''))});
 const pages=[];for(let i=0;i<lines.length;i+=42)pages.push(lines.slice(i,i+42));if(!pages.length)pages.push(['XCard Statement','No transactions']);
 const objects=[],pageRefs=[],fontId=3+pages.length*2;objects[1]='<< /Type /Catalog /Pages 2 0 R >>';
 pages.forEach((p,i)=>pageRefs.push((3+i*2)+' 0 R'));objects[2]='<< /Type /Pages /Kids ['+pageRefs.join(' ')+'] /Count '+pages.length+' >>';
 pages.forEach((p,i)=>{const id=3+i*2,stream='BT /F1 9 Tf 42 800 Td 13 TL '+p.map(line=>'('+pdfText(line)+') Tj T*').join(' ')+' ET';objects[id]='<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 '+fontId+' 0 R >> >> /Contents '+(id+1)+' 0 R >>';objects[id+1]='<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream'});
 objects[fontId]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';let out='%PDF-1.4\n';const offsets=[0];
 for(let i=1;i<objects.length;i++){offsets[i]=out.length;out+=i+' 0 obj\n'+objects[i]+'\nendobj\n'}
 const xref=out.length;out+='xref\n0 '+objects.length+'\n0000000000 65535 f \n';for(let i=1;i<objects.length;i++)out+=String(offsets[i]).padStart(10,'0')+' 00000 n \n';out+='trailer\n<< /Size '+objects.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';return out;
}
if(typeof window!=='undefined')window.XReport={csvStatement,pdfStatement};
