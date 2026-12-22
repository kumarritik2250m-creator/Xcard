import { createRemoteJWKSet, jwtVerify } from "jose";
import { handleXora } from "./xora.js";

const FIREBASE_PROJECT = "xpord-8a5e5";
const GOOGLE_JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
const GMAIL_API = "https://gmail.googleapis.com/gmail/v1";
const BANK_DOMAINS = {
  "kotak.bank.in":"Kotak Mahindra Bank","kotak.com":"Kotak Mahindra Bank",
  "hdfcbank.com":"HDFC Bank","hdfcbank.net":"HDFC Bank","icicibank.com":"ICICI Bank",
  "sbi.co.in":"State Bank of India","onlinesbi.sbi":"State Bank of India",
  "axisbank.com":"Axis Bank","axisbank.co.in":"Axis Bank","pnb.co.in":"Punjab National Bank",
  "bankofbaroda.com":"Bank of Baroda","canarabank.com":"Canara Bank","unionbankofindia.bank.in":"Union Bank of India",
  "idfcfirstbank.com":"IDFC FIRST Bank","federalbank.co.in":"Federal Bank","indusind.com":"IndusInd Bank",
  "yesbank.in":"YES BANK","rblbank.com":"RBL Bank","aubank.in":"AU Small Finance Bank","idbi.co.in":"IDBI Bank",
  "bandhanbank.com":"Bandhan Bank","indianbank.in":"Indian Bank","centralbankofindia.co.in":"Central Bank of India",
  "bankofindia.co.in":"Bank of India","uco.bank.in":"UCO Bank","iob.in":"Indian Overseas Bank","ippbonline.com":"India Post Payments Bank",
  "dbs.com":"DBS Bank","hsbc.co.in":"HSBC India","standardchartered.com":"Standard Chartered"
};
function bankDomainInfo(value) {
  const raw=String(value||"").toLowerCase();
  const email=(raw.match(/[a-z0-9._%+-]+@([a-z0-9.-]+\.[a-z]{2,})/i)||[])[1];
  const domain=(email||raw.match(/([a-z0-9.-]+\.[a-z]{2,})/i)?.[1]||"").replace(/\.$/,"");
  const match=Object.keys(BANK_DOMAINS).sort((a,b)=>b.length-a.length).find(d=>domain===d||domain.endsWith("."+d));
  return match?{domain,name:BANK_DOMAINS[match],email:(raw.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i)||[])[0]||""}:null;
}
function bankSender(from) { return bankDomainInfo(from); }

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function json(data, status=200, headers={}) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type":"application/json; charset=utf-8", "cache-control":"no-store", ...headers } });
}
function cors(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = new Set(["capacitor://localhost","http://localhost","https://localhost", env.APP_ORIGIN].filter(Boolean));
  const headers = { "Vary":"Origin", "Access-Control-Allow-Headers":"Authorization, Content-Type", "Access-Control-Allow-Methods":"GET, POST, OPTIONS" };
  if (allowed.has(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}
function b64(bytes) {
  let s=""; for (const b of new Uint8Array(bytes)) s+=String.fromCharCode(b);
  return btoa(s).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
}
function unb64(value) {
  const s=String(value).replace(/-/g,"+").replace(/_/g,"/");
  const raw=atob(s+"=".repeat((4-s.length%4)%4));
  return Uint8Array.from(raw,c=>c.charCodeAt(0));
}
async function hmac(value, secret) {
  const key=await crypto.subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign","verify"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC",key,encoder.encode(value)));
}
async function makeState(uid, secret, registeredAt) {
  const safeRegisteredAt=Number.isFinite(Number(registeredAt))&&Number(registeredAt)>0?Math.min(Number(registeredAt),Date.now()):Date.now();
  const payload=b64(encoder.encode(JSON.stringify({uid,registeredAt:safeRegisteredAt,exp:Date.now()+10*60*1000,nonce:crypto.randomUUID()})));
  return payload+"."+b64(await hmac(payload,secret));
}
async function checkState(state, secret) {
  const [payload,signature]=String(state||"").split(".");
  if(!payload||!signature)throw new Error("Invalid OAuth state");
  const expected=await hmac(payload,secret);
  const actual=unb64(signature);
  if(actual.length!==expected.length)throw new Error("Invalid OAuth state signature");
  let diff=0; for(let i=0;i<expected.length;i++)diff|=expected[i]^actual[i];
  if(diff)throw new Error("Invalid OAuth state signature");
  const data=JSON.parse(decoder.decode(unb64(payload)));
  if(!data.uid||!data.exp||Date.now()>data.exp)throw new Error("OAuth session expired");
  return data;
}
async function verifyUser(request) {
  const auth=request.headers.get("Authorization")||"";
  if(!auth.startsWith("Bearer "))throw new Error("Missing Firebase sign-in");
  try {
    const {payload}=await jwtVerify(auth.slice(7),GOOGLE_JWKS,{issuer:"https://securetoken.google.com/"+FIREBASE_PROJECT,audience:FIREBASE_PROJECT,algorithms:["RS256"]});
    if(!payload.sub)throw new Error("Invalid Firebase account");
    return payload;
  } catch(e) {throw new Error("Invalid Firebase sign-in")}
}
async function keyFromEnv(env) {
  const raw=unb64(env.GMAIL_TOKEN_ENCRYPTION_KEY||"");
  if(raw.length!==32)throw new Error("GMAIL_TOKEN_ENCRYPTION_KEY must be base64 for exactly 32 bytes");
  return crypto.subtle.importKey("raw",raw,{name:"AES-GCM"},false,["encrypt","decrypt"]);
}
async function encrypt(value,env) {
  const key=await keyFromEnv(env),iv=crypto.getRandomValues(new Uint8Array(12));
  const data=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,encoder.encode(value));
  return JSON.stringify({iv:b64(iv),data:b64(data)});
}
async function decrypt(value,env) {
  const x=typeof value==="string"?JSON.parse(value):value;
  const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(x.iv)},await keyFromEnv(env),unb64(x.data));
  return decoder.decode(plain);
}
async function googleTokenRequest(body,env) {
  const form=new URLSearchParams({...body,client_id:env.GMAIL_CLIENT_ID,client_secret:env.GMAIL_CLIENT_SECRET,redirect_uri:env.GOOGLE_REDIRECT_URI});
  const res=await fetch(TOKEN_URL,{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:form});
  const data=await res.json();
  if(!res.ok)throw new Error(data.error_description||data.error||"Google OAuth token request failed");
  return data;
}
async function gmailFetch(path,accessToken,options={}) {
  const res=await fetch(GMAIL_API+path,{...options,headers:{Authorization:"Bearer "+accessToken,...(options.headers||{})}});
  const data=await res.json().catch(()=>({}));
  if(!res.ok){const e=new Error(data.error?.message||"Gmail API error "+res.status);e.status=res.status;throw e;}
  return data;
}
async function getAccessToken(conn,env) {
  const refresh=await decrypt(conn.refresh_token,env);
  const data=await googleTokenRequest({grant_type:"refresh_token",refresh_token:refresh},env);
  return data.access_token;
}
function decodeBody(data) {
  const raw=String(data||"").replace(/-/g,"+").replace(/_/g,"/");
  try{return decoder.decode(Uint8Array.from(atob(raw+"=".repeat((4-raw.length%4)%4)),c=>c.charCodeAt(0)));}catch{return "";}
}
function collectParts(part,out=[]) {
  if(!part)return out;
  if(["text/plain","text/html"].includes(part.mimeType)&&part.body?.data)out.push(decodeBody(part.body.data));
  for(const p of part.parts||[])collectParts(p,out);
  return out;
}
function header(headers,name) {return (headers||[]).find(h=>String(h.name).toLowerCase()===name.toLowerCase())?.value||"";}
function dateFromTimestamp(timestamp=Date.now()) {
  const value=Number(timestamp);
  return String(Math.floor((Number.isFinite(value)&&value>0?Math.min(value,Date.now()):Date.now())/1000));
}
const GMAIL_BATCH_SIZE=3;
function uniqueMessageIds(values){return [...new Set((Array.isArray(values)?values:[]).filter(x=>typeof x==="string"&&x.trim()).map(x=>x.trim()))]}
function takeMessageBatch(values,size=GMAIL_BATCH_SIZE){const queue=uniqueMessageIds(values);return {batch:queue.slice(0,size),remaining:queue.slice(size)}}
function parseEmail(message) {
  const p=message.payload||{},headers=p.headers||[],subject=header(headers,"subject"),from=header(headers,"from"),date=header(headers,"date");
  const bank=bankSender(from);if(!bank)return null;
  const body=[subject,...collectParts(p)].join("\n").replace(/<[^>]*>/g," ").replace(/&nbsp;/g," ");
  // Require an explicit account/card suffix so unrelated bank marketing alerts are ignored.
  const suffixText=subject+" "+body;
  const suffixMatch=suffixText.match(/(?:ending|ends?\s+with|last\s*4(?:\s*digits?)?|(?:card|account|a\/c|\bac\b|acct)(?:\s*(?:no\.?|number))?)\s*[:#-]?\s*(?:[x*•]{1,}\s*)?(\d{4})\b/i)
    || suffixText.match(/(?:card|account|a\/c|\bac\b|acct)(?:\s*(?:no\.?|number))?[x*•]{1,}\s*(\d{4})\b/i)
    || suffixText.match(/(?:kotak|hdfc|icici|sbi|axis|pnb|boi|bank\s+of\s+india|bob|canara|union|idfc|yes|indusind|federal|idbi|bandhan|ippb)(?:\s+(?:mahindra|first|bank))?\s*[-–—]\s*(\d{4})\b/i);
  const accountHint=suffixMatch?(suffixMatch[1]||""):"";
  if(!accountHint)return null;
  const signal=subject+" "+from+" "+body;
  if(/\b(?:otp|one.time.password|verification code|login alert|statement is ready|failed|declined|unsuccessful|insufficient funds|payment request|collect request)\b/i.test(signal))return null;
  if(/special offer|coupon|voucher|reward|refer(?:ral)? bonus|cashback up to|claim your|limited time offer|pre-approved loan/i.test(signal)&&!/(debited|credited|successful transaction|payment successful)/i.test(signal))return null;
  if(!/(upi|transaction|debited|credited|payment|withdrawn|deposit|transfer|neft|imps|rtgs|paid|received|purchase|spent|refund)/i.test(signal))return null;
  const matches=[...body.matchAll(/(?:₹|\bINR\s*|\bRs\.?\s*)([\d,]+(?:\.\d{1,2})?)/gi),...body.matchAll(/([\d,]+(?:\.\d{1,2})?)\s*(?:INR|rupees)/gi)];
  if(!matches.length)return null;
  const amount=Number(matches[0][1].replace(/,/g,""));if(!Number.isFinite(amount)||amount<=0)return null;
  const uc=/has\s+sent\s+(?:₹|rs\.?|inr)\s?[\d,]+(?:\.\d{1,2})?\s+to\s+your\s+(?:bank\s+)?account|credited\s+(?:to|in|into)\s+(?:your\s+)?(?:[a-z]+\s+){0,3}(?:a\/c|\bac\b|a\.c\.?|acct|account|bank\s+account|card|[x*•]{1,}\s?\d{4})|\byour\s+(?:[a-z]+\s+){0,3}(?:a\/c|\bac\b|a\.c\.?|acct|account|card)(?:\s*(?:no\.?|number))?\s*(?:[x*•.\-\s]{0,14}\d{4})?\s+(?:has\s+been\s+|is\s+)?credited\b|\b(?:received|credited)\s+(?:(?:₹|rs\.?|inr)\s?[\d,]+(?:\.\d{1,2})?\s+)?(?:in|into)\s+your\b|\bdeposited\s+(?:in|into|to)\s+your\b/i;
  const ud=/\bdebited\s+(?:from\s+)?(?:your\s+)?(?:[a-z]+\s+){0,3}(?:a\/c|\bac\b|a\.c\.?|acct|account|card|[x*•]{1,}\s?\d{4})|\bamount\s+debited\s+from\b|\byour\s+(?:[a-z]+\s+){0,3}(?:a\/c|\bac\b|a\.c\.?|acct|account|card)(?:\s*(?:no\.?|number))?\s*(?:[x*•.\-\s]{0,14}\d{4})?\s+(?:has\s+been\s+|is\s+)?debited\b|\bwithdrawn\s+from\s+(?:your\s+)?(?:a\/c|\bac\b|acct|account|atm|card)\b/i;
  const uci=body.search(uc),udi=body.search(ud);
  let incoming=false,outgoing=false;
  if(uci>=0&&udi<0)incoming=true;
  else if(udi>=0&&uci<0)outgoing=true;
  else if(uci>=0&&udi>=0){incoming=uci<udi;outgoing=!incoming}
  else{
    incoming=/(credited|received|deposited|refund|cashback received)/i.test(body);
    outgoing=/(debited|withdrawn|paid|sent|transferred|purchase|spent)/i.test(body);
  }
  if(incoming===outgoing)return null;
  const reference=(body.match(/(?:UTR|RRN|UPI\s*Ref(?:erence)?|Txn\s*ID|Transaction\s*ID|Ref(?:erence)?\s*(?:No|Number))\s*[:#-]?\s*([A-Z0-9]{8,})/i)||[])[1]||"";
  const timestamp=Date.parse(date)||Number(message.internalDate)||Date.now();
  const clean=body.replace(/\s+/g," ").slice(0,180);
  return {id:"gmail:"+message.id,accountHint,amount,direction:incoming?"income":"expense",counterparty:(subject||from||"Bank transaction").slice(0,90),category:/food|swiggy|zomato|restaurant/i.test(clean)?"Food":/amazon|flipkart|shopping/i.test(clean)?"Shopping":"Transfer",account:"",paymentMethod:"Gmail",reference,source:"gmail",sourceApp:"Gmail · "+bank.name,bankName:bank.name,bankDomain:bank.domain,bankEmail:bank.email,status:"detected",confidence:reference?"high":"medium",timestamp,note:"Automatically detected from a Gmail transaction email. Check the details against your bank record."};
}
async function saveMessage(uid,accessToken,messageId,env) {
  try {
    const msg=await gmailFetch("/users/me/messages/"+encodeURIComponent(messageId)+"?format=full",accessToken);
    const tx=parseEmail(msg);if(!tx)return;
    const id=tx.id.replace(/[^a-zA-Z0-9_-]/g,"_");
    await env.DB.prepare("INSERT OR IGNORE INTO gmail_transactions (uid,id,payload,created_at,message_id) VALUES (?,?,?,?,?)").bind(uid,id,await encrypt(JSON.stringify(tx),env),Date.now(),messageId).run();
  } catch(e) {if(e.status!==404)throw e;}
}
async function syncOne(uid,conn,env) {
  const access=await getAccessToken(conn,env);
  const pending=uniqueMessageIds(conn.pending_ids?JSON.parse(conn.pending_ids):[]);
  if(pending.length) {
    const {batch,remaining}=takeMessageBatch(pending);
    for(const id of batch)await saveMessage(uid,access,id,env);
    await env.DB.prepare("UPDATE gmail_connections SET pending_ids=?,last_batch_at=?,last_batch_count=?,scanned_total=scanned_total+?,last_error=NULL WHERE uid=?").bind(remaining.length?JSON.stringify(remaining):null,Date.now(),batch.length,batch.length,uid).run();
    return batch.length;
  }
  if(!conn.initial_complete) {
    const url=new URL("/users/me/messages",GMAIL_API);url.searchParams.set("q","in:anywhere after:"+(conn.initial_after||dateFromTimestamp()));url.searchParams.set("maxResults","3");
    if(conn.page_token)url.searchParams.set("pageToken",conn.page_token);
    const page=await gmailFetch(url.pathname+url.search,access);
    for(const item of page.messages||[])await saveMessage(uid,access,item.id,env);
    const next=page.nextPageToken||null;
    if(next)await env.DB.prepare("UPDATE gmail_connections SET page_token=?,last_batch_at=?,last_batch_count=?,scanned_total=scanned_total+?,last_error=NULL WHERE uid=?").bind(next,Date.now(),(page.messages||[]).length,(page.messages||[]).length,uid).run();
    else {
      const profile=await gmailFetch("/users/me/profile",access);
      await env.DB.prepare("UPDATE gmail_connections SET initial_complete=1,page_token=NULL,history_id=?,last_batch_at=?,last_batch_count=?,scanned_total=scanned_total+?,last_error=NULL WHERE uid=?").bind(conn.initial_history_id||profile.historyId,Date.now(),(page.messages||[]).length,(page.messages||[]).length,uid).run();
    }
    return (page.messages||[]).length;
  }
  let path="/users/me/history?startHistoryId="+encodeURIComponent(conn.history_id||"")+"&historyTypes=messageAdded&maxResults=500";
  if(conn.history_page_token)path+="&pageToken="+encodeURIComponent(conn.history_page_token);
  let page;
  try {page=await gmailFetch(path,access);}
  catch(e) {
    if(e.status===404) {
      const profile=await gmailFetch("/users/me/profile",access);
      await env.DB.prepare("UPDATE gmail_connections SET initial_complete=0,page_token=NULL,history_page_token=NULL,pending_ids=NULL,initial_history_id=?,history_id=?,last_error=? WHERE uid=?").bind(profile.historyId,profile.historyId,"Gmail history cursor expired; restarting safe full scan",uid).run();
      return 0;
    }
    throw e;
  }
  const ids=new Set();for(const h of page.history||[])for(const item of h.messagesAdded||[])if(item.message?.id)ids.add(item.message.id);
  const {batch,remaining}=takeMessageBatch([...ids]);
  for(const id of batch)await saveMessage(uid,access,id,env);
  const nextHistoryPage=page.nextPageToken||null;
  let newHistoryId=conn.history_id;
  if(!remaining.length&&!nextHistoryPage) {
    const profile=await gmailFetch("/users/me/profile",access);
    newHistoryId=profile.historyId||page.historyId||conn.history_id;
  }
  await env.DB.prepare("UPDATE gmail_connections SET history_id=?,history_page_token=?,pending_ids=?,last_batch_at=?,last_batch_count=?,scanned_total=scanned_total+?,last_error=NULL WHERE uid=?").bind(newHistoryId,nextHistoryPage,remaining.length?JSON.stringify(remaining):null,Date.now(),batch.length,batch.length,uid).run();
  return batch.length;
}
async function route(request,env) {
  const url=new URL(request.url),path=url.pathname.replace(/\/$/,"");
  const headers=cors(request,env);
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(path==="/gmailOAuthCallback"&&request.method==="GET") {
    if(url.searchParams.get("error"))return Response.redirect("xcard://gmail-connected?status=denied",302);
    try {
      const state=await checkState(url.searchParams.get("state"),env.GMAIL_STATE_SECRET);
      const tokens=await googleTokenRequest({grant_type:"authorization_code",code:url.searchParams.get("code")||""},env);
      if(!tokens.refresh_token)throw new Error("Google did not return a refresh token; reconnect and approve offline access.");
      const access=tokens.access_token;
      const profile=await gmailFetch("/users/me/profile",access);
      await env.DB.prepare("INSERT INTO gmail_connections (uid,email,refresh_token,history_id,initial_history_id,initial_after,initial_complete,page_token,scanned_total,connected_at) VALUES (?,?,?,?,?,?,0,NULL,0,?) ON CONFLICT(uid) DO UPDATE SET email=excluded.email,refresh_token=excluded.refresh_token,history_id=excluded.history_id,initial_history_id=excluded.initial_history_id,initial_after=excluded.initial_after,initial_complete=0,page_token=NULL,scanned_total=0,connected_at=excluded.connected_at,last_error=NULL").bind(state.uid,profile.emailAddress,await encrypt(tokens.refresh_token,env),profile.historyId||null,profile.historyId||null,dateFromTimestamp(state.registeredAt),Date.now()).run();
      return Response.redirect("xcard://gmail-connected?status=connected",302);
    } catch(e) {console.error("Gmail OAuth callback failed",e.status||"oauth_error");return Response.redirect("xcard://gmail-connected?status=error",302);}
  }
  try {
    const user=await verifyUser(request);
    if(path==="/xoraAgent"&&request.method==="POST")return await handleXora(request,env,headers);
    if(path==="/gmailAuthUrl"&&request.method==="POST") {
      const body=await request.json().catch(()=>({}));
      const state=await makeState(user.sub,env.GMAIL_STATE_SECRET,body.registeredAt);
      const auth=new URL("https://accounts.google.com/o/oauth2/v2/auth");
      auth.searchParams.set("client_id",env.GMAIL_CLIENT_ID);auth.searchParams.set("redirect_uri",env.GOOGLE_REDIRECT_URI);auth.searchParams.set("response_type","code");auth.searchParams.set("access_type","offline");auth.searchParams.set("prompt","consent select_account");auth.searchParams.set("scope",GMAIL_SCOPE);auth.searchParams.set("state",state);
      return json({url:auth.toString()},200,headers);
    }
    if(path==="/gmailInitializeScan"&&request.method==="POST") {
      const body=await request.json().catch(()=>({}));
      const registeredAt=Number(body.registeredAt);
      if(!Number.isFinite(registeredAt)||registeredAt<=0)throw new Error("Missing XCard registration date");
      const row=await env.DB.prepare("SELECT registered_at,history_id,connected FROM gmail_connections WHERE uid=?").bind(user.sub).first();
      if(!row||!row.connected)return json({connected:false},200,headers);
      if(!row.registered_at) {
        await env.DB.prepare("UPDATE gmail_connections SET registered_at=?,initial_after=?,initial_history_id=history_id,initial_complete=0,page_token=NULL,history_page_token=NULL,pending_ids=NULL,scanned_total=0,last_error=NULL WHERE uid=?")
          .bind(Math.min(registeredAt,Date.now()),dateFromTimestamp(registeredAt),user.sub).run();
        return json({initialized:true},200,headers);
      }
      return json({initialized:false},200,headers);
    }
    if(path==="/gmailConnectionStatus"&&request.method==="GET") {
      const row=await env.DB.prepare("SELECT email,initial_complete,last_batch_at,last_batch_count,scanned_total,last_error,connected FROM gmail_connections WHERE uid=?").bind(user.sub).first();
      return json(row&&row.connected?{connected:true,emailAddress:row.email,initialComplete:!!row.initial_complete,lastBatchAt:row.last_batch_at||null,lastSyncAt:row.last_batch_at||null,lastBatchCount:row.last_batch_count||0,scannedTotal:row.scanned_total||0,lastError:row.last_error||null}:{connected:false},200,headers);
    }
    if(path==="/gmailGetTransactions"&&request.method==="GET") {
      const cursor=url.searchParams.get("cursor")||"";
      let page;
      if(cursor) {
        const row=await env.DB.prepare("SELECT created_at,id FROM gmail_transactions WHERE uid=? AND id=?").bind(user.sub,cursor).first();
        page=row?await env.DB.prepare("SELECT id,payload FROM gmail_transactions WHERE uid=? AND (created_at>? OR (created_at=? AND id>?)) ORDER BY created_at,id LIMIT 50").bind(user.sub,row.created_at,row.created_at,row.id).all():await env.DB.prepare("SELECT id,payload FROM gmail_transactions WHERE uid=? ORDER BY created_at,id LIMIT 50").bind(user.sub).all();
      } else page=await env.DB.prepare("SELECT id,payload FROM gmail_transactions WHERE uid=? ORDER BY created_at,id LIMIT 50").bind(user.sub).all();
      const items=[];for(const row of page.results||[]){const tx=JSON.parse(await decrypt(row.payload,env));if(tx.source!=="gmail"||bankDomainInfo(tx.bankEmail||tx.bankDomain||tx.sourceApp))items.push(tx);}
      const last=page.results?.length?page.results[page.results.length-1].id:cursor;
      return json({items,lastCursor:last,nextCursor:page.results?.length===50?last:null},200,headers);
    }
    if(path==="/gmailDisconnect"&&request.method==="POST") {
      const row=await env.DB.prepare("SELECT refresh_token FROM gmail_connections WHERE uid=?").bind(user.sub).first();
      if(row) {
        try {const refresh=await decrypt(row.refresh_token,env);await fetch("https://oauth2.googleapis.com/revoke",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({token:refresh})});}catch(e){console.warn("Gmail token revoke failed",e.status||"revoke_error");}
        await env.DB.prepare("DELETE FROM gmail_connections WHERE uid=?").bind(user.sub).run();
      }
      return json({connected:false},200,headers);
    }
    return json({error:"Not found"},404,headers);
  } catch(e) {
    const status=/Firebase|sign-in|Invalid|expired|JWT|token/i.test(String(e.message||""))?401:500;
    console.error("Gmail Worker request failed",status,e.status||"request_error");
    return json({error:status===401?"Authentication required":"Request failed"},status,headers);
  }
}
export default {
  async fetch(request,env) {return route(request,env);},
  async scheduled(controller,env,ctx) {
    const page=await env.DB.prepare("SELECT uid FROM gmail_connections WHERE connected=1 ORDER BY COALESCE(last_batch_at,0) ASC LIMIT 3").all();
    for(const row of page.results||[]){
      const conn=await env.DB.prepare("SELECT * FROM gmail_connections WHERE uid=?").bind(row.uid).first();
      if(!conn)continue;
      try {await syncOne(row.uid,conn,env);}
      catch(e) {
        console.error("Scheduled Gmail sync failed",e.status||"sync_error");
        await env.DB.prepare("UPDATE gmail_connections SET last_error=?,last_batch_at=? WHERE uid=?").bind("Scheduled sync failed",Date.now(),row.uid).run();
        if(e.status===401||e.status===403)await env.DB.prepare("UPDATE gmail_connections SET connected=0 WHERE uid=?").bind(row.uid).run();
      }
    }
  }
};
