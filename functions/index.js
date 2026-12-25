const {onRequest}=require("firebase-functions/v2/https");
const {onSchedule}=require("firebase-functions/v2/scheduler");
const {defineSecret}=require("firebase-functions/params");
const admin=require("firebase-admin");
const {google}=require("googleapis");
const crypto=require("node:crypto");

admin.initializeApp();
const db=admin.firestore();
const CLIENT_ID=defineSecret("GMAIL_CLIENT_ID");
const CLIENT_SECRET=defineSecret("GMAIL_CLIENT_SECRET");
const STATE_SECRET=defineSecret("GMAIL_STATE_SECRET");
const TOKEN_KEY=defineSecret("GMAIL_TOKEN_ENCRYPTION_KEY");
const REGION="us-central1";
const BASE=`https://${REGION}-xpord-8a5e5.cloudfunctions.net`;
const REDIRECT_URI=BASE+"/gmailOAuthCallback";
const SCOPES=["https://www.googleapis.com/auth/gmail.readonly"];

function oauth(){return new google.auth.OAuth2(CLIENT_ID.value(),CLIENT_SECRET.value(),REDIRECT_URI)}
function b64(v){return Buffer.from(v).toString("base64url")}
function signState(uid){const payload=b64(JSON.stringify({uid,iat:Date.now(),nonce:crypto.randomBytes(16).toString("hex")}));const sig=crypto.createHmac("sha256",STATE_SECRET.value()).update(payload).digest("base64url");return payload+"."+sig}
function verifyState(state){const [payload,sig]=String(state||"").split(".");if(!payload||!sig)throw new Error("Invalid OAuth state");const expected=crypto.createHmac("sha256",STATE_SECRET.value()).update(payload).digest();const got=Buffer.from(sig,"base64url");if(got.length!==expected.length||!crypto.timingSafeEqual(got,expected))throw new Error("OAuth state verification failed");const data=JSON.parse(Buffer.from(payload,"base64url").toString());if(!data.uid||Date.now()-data.iat>10*60*1000)throw new Error("OAuth session expired");return data}
function key(){const k=Buffer.from(TOKEN_KEY.value(),"base64");if(k.length!==32)throw new Error("GMAIL_TOKEN_ENCRYPTION_KEY must be a base64-encoded 32-byte key");return k}
function encrypt(value){const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv("aes-256-gcm",key(),iv);const body=Buffer.concat([cipher.update(value,"utf8"),cipher.final()]);return {iv:b64(iv),body:b64(body),tag:b64(cipher.getAuthTag())}}
function decrypt(x){const d=crypto.createDecipheriv("aes-256-gcm",key(),Buffer.from(x.iv,"base64url"));d.setAuthTag(Buffer.from(x.tag,"base64url"));return Buffer.concat([d.update(Buffer.from(x.body,"base64url")),d.final()]).toString("utf8")}
async function verifyUser(req){const h=String(req.headers.authorization||"");if(!h.startsWith("Bearer "))throw new Error("Missing Firebase sign-in");return admin.auth().verifyIdToken(h.slice(7))}
function cors(req,res){const origin=req.headers.origin||"";if(["capacitor://localhost","http://localhost","https://localhost"].includes(origin))res.set("Access-Control-Allow-Origin",origin);res.set("Vary","Origin");res.set("Access-Control-Allow-Headers","Authorization, Content-Type");res.set("Access-Control-Allow-Methods","GET, POST, OPTIONS");if(req.method==="OPTIONS"){res.status(204).end();return true}return false}
function send(res,status,obj){res.status(status).set("Cache-Control","no-store").json(obj)}
function redirect(res,status){res.set("Cache-Control","no-store").redirect(302,"xcard://gmail-connected?status="+encodeURIComponent(status))}
function textParts(part,out=[]){if(!part)return out;if((part.mimeType==="text/plain"||part.mimeType==="text/html")&&part.body&&part.body.data){out.push(Buffer.from(part.body.data,"base64url").toString("utf8"))}for(const p of part.parts||[])textParts(p,out);return out}
function header(headers,name){return ((headers||[]).find(h=>String(h.name).toLowerCase()===name.toLowerCase())||{}).value||""}
function parseEmail(message){const p=message.payload||{},headers=p.headers||[],subject=header(headers,"subject"),from=header(headers,"from"),date=header(headers,"date");const body=[subject,...textParts(p)].join("\n").replace(/<[^>]*>/g," ").replace(/&nbsp;/g," ");const lower=body.toLowerCase();
 if(!/(upi|transaction|debited|credited|payment|withdrawn|deposit|transfer|neft|imps|rtgs|paid|received|purchase|spent|refund)/i.test(subject+" "+from+" "+body))return null;
 if(/otp|one.time.password|verification code|login alert|statement is ready/i.test(subject)&&!/(debited|credited|transaction|payment)/i.test(body))return null;
 const amountMatches=[...body.matchAll(/(?:₹|\bINR\s*|\bRs\.?\s*)([\d,]+(?:\.\d{1,2})?)/gi),...body.matchAll(/([\d,]+(?:\.\d{1,2})?)\s*(?:INR|rupees)/gi)];
 if(!amountMatches.length)return null;
 const amount=Number(amountMatches[0][1].replace(/,/g,""));if(!Number.isFinite(amount)||amount<=0)return null;
 const incoming=/(credited|received|deposited|refund|cashback received)/i.test(body),outgoing=/(debited|withdrawn|paid|sent|transferred|purchase|spent)/i.test(body);if(incoming===outgoing)return null;
 const ref=(body.match(/(?:UTR|RRN|UPI\s*Ref(?:erence)?|Txn\s*ID|Transaction\s*ID|Ref(?:erence)?\s*(?:No|Number))\s*[:#-]?\s*([A-Z0-9]{8,})/i)||[])[1]||"";
 const dateMs=Date.parse(date)||Number(message.internalDate)||Date.now();
 const clean=body.replace(/\s+/g," ").slice(0,180);
 return {id:"gmail:"+message.id,amount,direction:incoming?"income":"expense",counterparty:(subject||from||"Bank transaction").slice(0,90),category:/food|swiggy|zomato|restaurant/i.test(clean)?"Food":/amazon|flipkart|shopping/i.test(clean)?"Shopping":"Transfer",account:"",paymentMethod:"Gmail",reference:ref,source:"gmail",sourceApp:"Gmail · "+((from.match(/@([^> ]+)/)||[])[1]||"Bank email"),status:"detected",confidence:ref?"high":"medium",timestamp:dateMs,note:"Detected from a Gmail transaction email. Verify before confirming."};
}
async function saveMessage(uid,gmail,id){try{const {data}=await gmail.users.messages.get({userId:"me",id,format:"full"});const tx=parseEmail(data);if(tx)await db.doc(`gmailTransactions/${uid}/items/${tx.id.replace(/[^a-zA-Z0-9_-]/g,"_")}`).set({payload:encrypt(JSON.stringify(tx)),createdAt:admin.firestore.FieldValue.serverTimestamp(),messageId:id},{merge:true});}catch(e){if(e.code!==404)throw e}}
async function getGmail(uid,conn){const refresh=decrypt(conn.refreshToken);const client=oauth();client.setCredentials({refresh_token:refresh});const gmail=google.gmail({version:"v1",auth:client});return {gmail,client}}
async function processUser(uid,ref,conn){const {gmail,client}=await getGmail(uid,conn);let scanned=0;
 if(!conn.initialComplete){
   const q={userId:"me",maxResults:500,q:"in:anywhere after:1970/01/01"};if(conn.pageToken)q.pageToken=conn.pageToken;
   const {data}=await gmail.users.messages.list(q);const ids=(data.messages||[]).map(x=>x.id);
   for(let i=0;i<ids.length;i+=10)await Promise.all(ids.slice(i,i+10).map(id=>saveMessage(uid,gmail,id)));
   scanned=ids.length;
   if(data.nextPageToken)await ref.set({pageToken:data.nextPageToken,lastBatchAt:admin.firestore.FieldValue.serverTimestamp(),lastBatchCount:scanned,scannedTotal:(Number(conn.scannedTotal)||0)+scanned,lastError:null},{merge:true});
   else {const profile=await gmail.users.getProfile({userId:"me"});await ref.set({initialComplete:true,pageToken:null,historyId:conn.initialHistoryId||conn.historyId,lastBatchAt:admin.firestore.FieldValue.serverTimestamp(),lastBatchCount:scanned},{merge:true})}
 }else{
   let data;
   try{({data}=await gmail.users.history.list({userId:"me",startHistoryId:conn.historyId,historyTypes:["messageAdded"],maxResults:500,pageToken:conn.historyPageToken||undefined}))}
   catch(e){if(e.code===404){const profile=await gmail.users.getProfile({userId:"me"});await ref.set({initialComplete:false,pageToken:null,historyPageToken:null,historyId:profile.data.historyId,initialHistoryId:profile.data.historyId,lastError:"Gmail history cursor expired; restarting safe full scan"},{merge:true});return 0}throw e}
   const ids=new Set();for(const h of data.history||[])for(const a of h.messagesAdded||[])if(a.message&&a.message.id)ids.add(a.message.id);
   for(const id of ids)await saveMessage(uid,gmail,id);
   const profile=await gmail.users.getProfile({userId:"me"});
   await ref.set({historyId:data.nextPageToken?conn.historyId:(profile.data.historyId||data.historyId||conn.historyId),historyPageToken:data.nextPageToken||null,lastBatchAt:admin.firestore.FieldValue.serverTimestamp(),lastBatchCount:ids.size,scannedTotal:(Number(conn.scannedTotal)||0)+ids.size,lastError:null},{merge:true});scanned=ids.size;
 }
 const creds=client.credentials||{};if(creds.expiry_date)await ref.set({tokenExpiry:creds.expiry_date},{merge:true});
 return scanned;
}
exports.gmailAuthUrl=onRequest({region:REGION,secrets:[CLIENT_ID,CLIENT_SECRET,STATE_SECRET]},async(req,res)=>{if(cors(req,res))return;if(req.method!=="POST")return send(res,405,{error:"POST required"});try{const u=await verifyUser(req);const url=oauth().generateAuthUrl({access_type:"offline",prompt:"consent select_account",include_granted_scopes:true,scope:SCOPES,state:signState(u.uid)});return send(res,200,{url})}catch(e){return send(res,401,{error:e.message})}});
exports.gmailOAuthCallback=onRequest({region:REGION,timeoutSeconds:540,memory:"512MiB",secrets:[CLIENT_ID,CLIENT_SECRET,STATE_SECRET,TOKEN_KEY]},async(req,res)=>{try{if(req.query.error) return redirect(res,"denied");const state=verifyState(req.query.state);const {tokens}=await oauth().getToken(String(req.query.code||""));if(!tokens.refresh_token)throw new Error("Google did not return a refresh token. Reconnect and approve offline access.");const ref=db.doc(`gmailConnections/${state.uid}`);const client=oauth();client.setCredentials(tokens);const gmail=google.gmail({version:"v1",auth:client});const profile=await gmail.users.getProfile({userId:"me"});await ref.set({connected:true,emailAddress:profile.data.emailAddress,refreshToken:encrypt(tokens.refresh_token),historyId:profile.data.historyId||null,initialHistoryId:profile.data.historyId||null,initialComplete:false,pageToken:null,scannedTotal:0,connectedAt:admin.firestore.FieldValue.serverTimestamp(),lastError:null},{merge:true});await processUser(state.uid,ref,(await ref.get()).data());return redirect(res,"connected")}catch(e){console.error("Gmail OAuth callback",e);return redirect(res,"error")}});
exports.gmailConnectionStatus=onRequest({region:REGION},async(req,res)=>{if(cors(req,res))return;try{const u=await verifyUser(req);const s=await db.doc(`gmailConnections/${u.uid}`).get();if(!s.exists)return send(res,200,{connected:false});const d=s.data();return send(res,200,{connected:!!d.connected,emailAddress:d.emailAddress||null,initialComplete:!!d.initialComplete,lastBatchAt:d.lastBatchAt?.toMillis?.()||null,lastBatchCount:d.lastBatchCount||0,scannedTotal:d.scannedTotal||0,lastError:d.lastError||null})}catch(e){return send(res,401,{error:e.message})}});
exports.gmailGetTransactions=onRequest({region:REGION,secrets:[TOKEN_KEY]},async(req,res)=>{if(cors(req,res))return;try{const u=await verifyUser(req);const col=db.collection("gmailTransactions").doc(u.uid).collection("items");let q=col.orderBy("createdAt").limit(200);const cursor=String(req.query.cursor||"");if(cursor){const snap=await col.doc(cursor).get();if(snap.exists)q=q.startAfter(snap)}const page=await q.get();const items=page.docs.map(d=>JSON.parse(decrypt(d.data().payload)));return send(res,200,{items,lastCursor:page.docs.length?page.docs[page.docs.length-1].id:cursor,nextCursor:page.size===200?page.docs[page.docs.length-1].id:null})}catch(e){return send(res,401,{error:e.message})}});
exports.gmailDisconnect=onRequest({region:REGION,secrets:[CLIENT_ID,CLIENT_SECRET,TOKEN_KEY]},async(req,res)=>{if(cors(req,res))return;try{const u=await verifyUser(req);const ref=db.doc(`gmailConnections/${u.uid}`);const snap=await ref.get();if(snap.exists){try{const token=decrypt(snap.data().refreshToken);await oauth().revokeToken(token)}catch(e){console.warn("Gmail token revoke failed",e.message)}}await ref.delete();return send(res,200,{connected:false})}catch(e){return send(res,401,{error:e.message})}});
exports.gmailBackgroundSync=onSchedule({schedule:"every 15 minutes",region:REGION,secrets:[CLIENT_ID,CLIENT_SECRET,TOKEN_KEY],timeoutSeconds:540,memory:"512MiB"},async()=>{const snap=await db.collectionGroup("gmailConnections").where("connected","==",true).get();for(const doc of snap.docs){const uid=doc.id;try{await processUser(uid,doc.ref,doc.data())}catch(e){console.error("Gmail sync failed for",uid,e.code||e.message);await doc.ref.set({lastError:String(e.message||e).slice(0,240),lastErrorAt:admin.firestore.FieldValue.serverTimestamp()},{merge:true});if(e.code===401||e.code===403||e.response?.data?.error==="invalid_grant")await doc.ref.set({connected:false},{merge:true})}}});
