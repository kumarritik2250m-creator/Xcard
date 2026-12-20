const TOOLS=[
{name:"get_transactions",description:"Read recent XCard transactions. Never invent transaction data.",parameters:{type:"OBJECT",properties:{direction:{type:"STRING",enum:["income","expense"]},status:{type:"STRING"}},required:[]}},
{name:"get_cards",description:"List saved cards with masked last four digits only.",parameters:{type:"OBJECT",properties:{},required:[]}},
{name:"get_banks",description:"List saved bank accounts with masked last four digits only.",parameters:{type:"OBJECT",properties:{},required:[]}},
{name:"report_summary",description:"Get current calendar month's confirmed income and expense totals.",parameters:{type:"OBJECT",properties:{},required:[]}},
{name:"add_transaction",description:"Add one manual transaction after the app asks for confirmation.",parameters:{type:"OBJECT",properties:{amount:{type:"NUMBER"},direction:{type:"STRING",enum:["income","expense"]},counterparty:{type:"STRING"},category:{type:"STRING"},note:{type:"STRING"}},required:["amount","direction"]}}
];
const SYSTEM="You are Xora, the assistant inside XCard Smart Money Tracker. Give direct, concise, useful answers in natural language. Use supplied XCard context and call tools for account-specific questions. Never guess balances, transaction amounts, dates, cards, banks or totals. Transactions with status detected or pending are unconfirmed and must not count in confirmed totals. Never request or reveal full card numbers, CVV, PIN, passwords or OTPs. To add a transaction, collect amount and income/expense direction, then call add_transaction; the app will ask for confirmation. Never claim an action succeeded unless its tool result confirms it. Never initiate payments or transfers. RESPONSE STYLE: Start with the answer, not a greeting or apology. For a total, put the key amount on its own line and explain the period and count nearby. For transaction lists, use at most 6 newest items, one per line, formatted exactly as \"₹20 · Expense · Kalip Dwivedy · Transfer\"; group truly identical repeats as \"×3\". For spending breakdowns, list category, amount and share on separate lines. Add one brief note about detected or pending transactions only when present. Use Indian number commas and ₹. Use simple line breaks; no markdown tables, code, HTML, SVG, image markup or decorative symbols. Keep routine answers to 2–8 lines and do not add filler."; 
function json(data,status=200,headers={}){return new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store",...headers}})}
const RETRY_STATUS=[429,500,503,504],THINKING=["minimal","low",null];
export async function handleXora(request,env,headers={}){
  if(!env.GEMINI_API_KEY)return json({error:"Xora AI is not configured. Add GEMINI_API_KEY as a Worker secret."},503,headers);
  const body=await request.json().catch(()=>({}));
  const history=Array.isArray(body.history)?body.history.slice(-14):[];
  let contents=history;
  if(body.toolResult)contents=[...contents,{role:"user",parts:[{functionResponse:{name:body.toolResult.name,response:{result:body.toolResult.response}}}]}];
  else if(body.message)contents=[...contents,{role:"user",parts:[{text:String(body.message).slice(0,3000)+"\n\nXCard context: "+JSON.stringify(body.context||{}).slice(0,12000)}]}];
  else return json({error:"A message or tool result is required."},400,headers);
  const model=String(env.GEMINI_MODEL||env.GEMINI_DEFAULT_MODEL||"").trim();
  if(!model)return json({error:"GEMINI_MODEL is not configured."},503,headers);
  const payload={system_instruction:{parts:[{text:SYSTEM}]},contents,tools:[{function_declarations:TOOLS}],generationConfig:{temperature:0.25,maxOutputTokens:700}};
  let level=0,r,data;
  const setThinking=()=>{if(THINKING[level])payload.generationConfig.thinkingConfig={thinkingLevel:THINKING[level]};else delete payload.generationConfig.thinkingConfig};
  setThinking();
  for(let attempt=0;attempt<3;attempt++){
    r=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":generateContent",{method:"POST",headers:{"content-type":"application/json","x-goog-api-key":env.GEMINI_API_KEY},body:JSON.stringify(payload)});
    data=await r.json().catch(()=>({}));
    if(r.ok)break;
    if(r.status===400&&/thinking/i.test(JSON.stringify(data))&&level<THINKING.length-1){level++;setThinking();continue}
    if(!RETRY_STATUS.includes(r.status))break;
    await new Promise(res=>setTimeout(res,250*(attempt+1)));
  }
  if(!r.ok){
    console.error("Xora Gemini request failed",r.status);
    const why=String(data?.error?.message||data?.error?.status||"no detail").slice(0,200);
    return json({error:"Xora AI request failed ("+r.status+"): "+why},502,headers);
  }
  const candidate=data.candidates?.[0],parts=candidate?.content?.parts||[],fn=parts.find(p=>p.functionCall)?.functionCall,next=[...contents,candidate?.content].filter(Boolean);
  if(fn)return json({toolCall:{name:fn.name,args:fn.args||{}},contents:next},200,headers);
  const reply=parts.filter(p=>p.text).map(p=>p.text).join("\n").trim();
  return json({reply:reply||"I couldn't prepare a response. Please try again.",contents:next},200,headers);
}
