package com.xcard.notificationreader;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONArray;
import org.json.JSONObject;

/** Durable, encrypted-at-rest notification inbox. Queue rows are removed only after JS confirms persistence. */
final class XcardNotificationStore extends SQLiteOpenHelper {
 private static final String DB="xcard_notification_queue.db";
 private static final int VERSION=4;
 private static final int MAX_ATTEMPTS=3;
 private static final int MAX_DEAD_LETTER=500;
 private static final int MAX_ALERT_LEDGER=10000;
 private static final String ALIAS="xcard.notification.queue.v1";
 private static XcardNotificationStore instance;
 static synchronized XcardNotificationStore get(Context context){
  if(instance==null)instance=new XcardNotificationStore(context.getApplicationContext());
  return instance;
 }
 private XcardNotificationStore(Context context){super(context,DB,null,VERSION);}
 @Override public void onCreate(SQLiteDatabase db){
  db.execSQL("CREATE TABLE notification_queue (event_id TEXT PRIMARY KEY NOT NULL, payload TEXT NOT NULL, created_at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, last_error TEXT)");
  db.execSQL("CREATE INDEX notification_queue_created ON notification_queue(created_at)");
  db.execSQL("CREATE INDEX notification_queue_attempts ON notification_queue(attempts, created_at)");
  db.execSQL("CREATE TABLE notification_dead_letter (event_id TEXT PRIMARY KEY NOT NULL, payload TEXT NOT NULL, created_at INTEGER NOT NULL, moved_at INTEGER NOT NULL, reason TEXT)");
  db.execSQL("CREATE INDEX notification_dead_letter_moved ON notification_dead_letter(moved_at)");
  db.execSQL("CREATE TABLE alerted_payment_ledger (alert_key TEXT PRIMARY KEY NOT NULL, content_key TEXT, event_time INTEGER NOT NULL DEFAULT 0, notif_done INTEGER NOT NULL DEFAULT 0, voice_done INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, channel TEXT, direction TEXT, amount_minor INTEGER NOT NULL DEFAULT 0, bank_name TEXT, account_hint TEXT, party TEXT, reference TEXT)");
  db.execSQL("CREATE INDEX alerted_payment_content ON alerted_payment_ledger(content_key)");
  db.execSQL("CREATE INDEX alerted_payment_updated ON alerted_payment_ledger(updated_at)");
  db.execSQL("CREATE INDEX alerted_payment_cross ON alerted_payment_ledger(direction, amount_minor, event_time)");
 }
 @Override public void onUpgrade(SQLiteDatabase db,int oldVersion,int newVersion){
  if(oldVersion<2){
   try{db.execSQL("ALTER TABLE notification_queue ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0");}catch(Exception ignored){}
   try{db.execSQL("ALTER TABLE notification_queue ADD COLUMN last_error TEXT");}catch(Exception ignored){}
   db.execSQL("CREATE INDEX IF NOT EXISTS notification_queue_attempts ON notification_queue(attempts, created_at)");
   db.execSQL("CREATE TABLE IF NOT EXISTS notification_dead_letter (event_id TEXT PRIMARY KEY NOT NULL, payload TEXT NOT NULL, created_at INTEGER NOT NULL, moved_at INTEGER NOT NULL, reason TEXT)");
   db.execSQL("CREATE INDEX IF NOT EXISTS notification_dead_letter_moved ON notification_dead_letter(moved_at)");
  }
  if(oldVersion<3){
   db.execSQL("CREATE TABLE IF NOT EXISTS alerted_payment_ledger (alert_key TEXT PRIMARY KEY NOT NULL, content_key TEXT, event_time INTEGER NOT NULL DEFAULT 0, notif_done INTEGER NOT NULL DEFAULT 0, voice_done INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL)");
   db.execSQL("CREATE INDEX IF NOT EXISTS alerted_payment_content ON alerted_payment_ledger(content_key)");
   db.execSQL("CREATE INDEX IF NOT EXISTS alerted_payment_updated ON alerted_payment_ledger(updated_at)");
  }
  if(oldVersion<4){
   try{db.execSQL("ALTER TABLE alerted_payment_ledger ADD COLUMN channel TEXT");}catch(Exception ignored){}
   try{db.execSQL("ALTER TABLE alerted_payment_ledger ADD COLUMN direction TEXT");}catch(Exception ignored){}
   try{db.execSQL("ALTER TABLE alerted_payment_ledger ADD COLUMN amount_minor INTEGER NOT NULL DEFAULT 0");}catch(Exception ignored){}
   try{db.execSQL("ALTER TABLE alerted_payment_ledger ADD COLUMN bank_name TEXT");}catch(Exception ignored){}
   try{db.execSQL("ALTER TABLE alerted_payment_ledger ADD COLUMN account_hint TEXT");}catch(Exception ignored){}
   try{db.execSQL("ALTER TABLE alerted_payment_ledger ADD COLUMN party TEXT");}catch(Exception ignored){}
   try{db.execSQL("ALTER TABLE alerted_payment_ledger ADD COLUMN reference TEXT");}catch(Exception ignored){}
   db.execSQL("CREATE INDEX IF NOT EXISTS alerted_payment_cross ON alerted_payment_ledger(direction, amount_minor, event_time)");
  }
 }
 synchronized boolean insert(JSONObject item)throws Exception{
  String id=item.optString("eventId","");
  if(id.isEmpty())throw new IllegalArgumentException("Missing notification event ID");
  ContentValues values=new ContentValues();values.put("event_id",id);
  values.put("payload",encrypt(item.toString()));values.put("created_at",item.optLong("postTime",System.currentTimeMillis()));
  return getWritableDatabase().insertWithOnConflict("notification_queue",null,values,SQLiteDatabase.CONFLICT_IGNORE)!=-1;
 }
 synchronized boolean update(JSONObject item)throws Exception{
    String id=item.optString("eventId","");
    if(id.isEmpty())return false;
    ContentValues values=new ContentValues();
    values.put("payload",encrypt(item.toString()));
    return getWritableDatabase().update("notification_queue",values,"event_id=?",new String[]{id})>0;
}
 /**
  * Atomically merges nativeNotificationDone/nativeVoiceDone using logical OR so concurrent
  * threads (e.g. TTS init flush vs onNotificationPosted) can never flip true back to false.
  */
 synchronized boolean mergeNativeDoneFlags(String eventId,boolean notifDone,boolean voiceDone){
  if(eventId==null||eventId.isEmpty())return false;
  SQLiteDatabase db=getWritableDatabase();
  try(Cursor c=db.query("notification_queue",new String[]{"payload"},"event_id=?",new String[]{eventId},null,null,null)){
   if(!c.moveToFirst())return false;
   JSONObject current=new JSONObject(decrypt(c.getString(0)));
   if(notifDone)current.put("nativeNotificationDone",true);
   if(voiceDone)current.put("nativeVoiceDone",true);
   ContentValues values=new ContentValues();
   values.put("payload",encrypt(current.toString()));
   return db.update("notification_queue",values,"event_id=?",new String[]{eventId})>0;
  }catch(Exception e){
   return false;
  }
 }
 synchronized boolean[] getAlertDoneState(String alertKey){
  boolean[] state=new boolean[]{false,false};
  if(alertKey==null||alertKey.isEmpty())return state;
  try(Cursor c=getReadableDatabase().query("alerted_payment_ledger",new String[]{"notif_done","voice_done"},"alert_key=?",new String[]{alertKey},null,null,null)){
   if(c.moveToFirst()){
    state[0]=c.getInt(0)!=0;
    state[1]=c.getInt(1)!=0;
   }
  }catch(Exception ignored){}
  return state;
 }
 synchronized boolean isContentRepost(String contentKey,long currentEventTime,boolean hasExplicitEventTime,boolean onlyAlertOnce){
  if(contentKey==null||contentKey.isEmpty())return false;
  try(Cursor c=getReadableDatabase().query("alerted_payment_ledger",new String[]{"event_time","notif_done","voice_done"},"content_key=? AND (notif_done=1 OR voice_done=1)",new String[]{contentKey},null,null,"event_time DESC","1")){
   if(!c.moveToFirst())return false;
   long prevTime=c.getLong(0);
   return XcardAlertGuard.isContentRepostDuplicate(prevTime,currentEventTime,hasExplicitEventTime,onlyAlertOnce);
  }catch(Exception e){
   return false;
  }
 }
 synchronized boolean[] findCrossSourceDoneState(String channel,XcardPaymentParser.Payment p,long eventTime){
  boolean[] state=new boolean[]{false,false};
  if(p==null||channel==null||channel.isEmpty())return state;
  long amountMinor=Math.round(p.amount*100.0);
  long scanWindow=Math.max(XcardAlertGuard.CROSS_SOURCE_WINDOW_MS,XcardAlertGuard.ATM_CROSS_SOURCE_WINDOW_MS);
  long minTime=eventTime>0L?eventTime-scanWindow:0L;
  long maxTime=eventTime>0L?eventTime+scanWindow:Long.MAX_VALUE;
  String dir=p.direction==null?"":p.direction.toLowerCase(java.util.Locale.ROOT);
  try(Cursor c=getReadableDatabase().query(
    "alerted_payment_ledger",
    new String[]{"channel","direction","amount_minor","bank_name","account_hint","party","reference","event_time","notif_done","voice_done"},
    "direction=? AND amount_minor=? AND (notif_done=1 OR voice_done=1) AND (event_time=0 OR (event_time>=? AND event_time<=?))",
    new String[]{dir,String.valueOf(amountMinor),String.valueOf(minTime),String.valueOf(maxTime)},
    null,null,"updated_at DESC","50")){
   while(c.moveToNext()){
    if(XcardAlertGuard.isCrossSourceMatch(
      c.getString(0),c.getString(1),c.getLong(2),c.getString(3),c.getString(4),c.getString(5),c.getString(6),c.getLong(7),
      channel,dir,amountMinor,p.bankName,p.accountHint,p.party,p.reference,eventTime)){
     if(c.getInt(8)!=0)state[0]=true;
     if(c.getInt(9)!=0)state[1]=true;
     if(state[0]&&state[1])break;
    }
   }
  }catch(Exception ignored){}
  return state;
 }
 synchronized void markAlertChannelDone(String alertKey,String contentKey,long eventTime,boolean notifDone,boolean voiceDone){
  markAlertChannelDone(alertKey,contentKey,eventTime,notifDone,voiceDone,"",null);
 }
 synchronized void markAlertChannelDone(String alertKey,String contentKey,long eventTime,boolean notifDone,boolean voiceDone,String channel,XcardPaymentParser.Payment p){
  if(alertKey==null||alertKey.isEmpty())return;
  if(!notifDone&&!voiceDone)return;
  SQLiteDatabase db=getWritableDatabase();
  boolean prevNotif=false,prevVoice=false;
  long prevEventTime=eventTime;
  String prevChannel="",prevDir="",prevBank="",prevAcct="",prevParty="",prevRef="";
  long prevMinor=0L;
  try(Cursor c=db.query("alerted_payment_ledger",new String[]{"event_time","notif_done","voice_done","channel","direction","amount_minor","bank_name","account_hint","party","reference"},"alert_key=?",new String[]{alertKey},null,null,null)){
   if(c.moveToFirst()){
    prevEventTime=Math.max(c.getLong(0),eventTime);
    prevNotif=c.getInt(1)!=0;
    prevVoice=c.getInt(2)!=0;
    prevChannel=c.getString(3)==null?"":c.getString(3);
    prevDir=c.getString(4)==null?"":c.getString(4);
    prevMinor=c.getLong(5);
    prevBank=c.getString(6)==null?"":c.getString(6);
    prevAcct=c.getString(7)==null?"":c.getString(7);
    prevParty=c.getString(8)==null?"":c.getString(8);
    prevRef=c.getString(9)==null?"":c.getString(9);
   }
  }catch(Exception ignored){}
  ContentValues cv=new ContentValues();
  cv.put("alert_key",alertKey);
  cv.put("content_key",contentKey==null?"":contentKey);
  cv.put("event_time",prevEventTime);
  cv.put("notif_done",(prevNotif||notifDone)?1:0);
  cv.put("voice_done",(prevVoice||voiceDone)?1:0);
  cv.put("updated_at",System.currentTimeMillis());
  cv.put("channel",(channel!=null&&!channel.isEmpty())?channel:prevChannel);
  if(p!=null){
   cv.put("direction",p.direction==null?prevDir:p.direction.toLowerCase(java.util.Locale.ROOT));
   cv.put("amount_minor",Math.round(p.amount*100.0));
   cv.put("bank_name",(p.bankName!=null&&!p.bankName.isEmpty())?p.bankName:prevBank);
   cv.put("account_hint",(p.accountHint!=null&&!p.accountHint.isEmpty())?p.accountHint:prevAcct);
   cv.put("party",(p.party!=null&&!p.party.isEmpty())?p.party:prevParty);
   cv.put("reference",(p.reference!=null&&!p.reference.isEmpty())?p.reference:prevRef);
  }else{
   cv.put("direction",prevDir);
   cv.put("amount_minor",prevMinor);
   cv.put("bank_name",prevBank);
   cv.put("account_hint",prevAcct);
   cv.put("party",prevParty);
   cv.put("reference",prevRef);
  }
  db.insertWithOnConflict("alerted_payment_ledger",null,cv,SQLiteDatabase.CONFLICT_REPLACE);
  db.execSQL("DELETE FROM alerted_payment_ledger WHERE alert_key IN (SELECT alert_key FROM alerted_payment_ledger ORDER BY updated_at DESC LIMIT -1 OFFSET "+MAX_ALERT_LEDGER+")");
 }
synchronized JSONArray peek(int limit)throws Exception{
  JSONArray out=new JSONArray();
  // Prioritize fresh (attempts=0) items so repeatedly unparsed messages can never starve new payment alerts.
  try(Cursor c=getReadableDatabase().query("notification_queue",new String[]{"event_id","payload","attempts"} ,null,null,null,null,"attempts ASC, created_at ASC",String.valueOf(limit))){
   while(c.moveToNext()){
    try{
     JSONObject item=new JSONObject(decrypt(c.getString(1)));
     item.put("queueId",c.getString(0));
     item.put("attempts",c.getInt(2));
     out.put(item);
    }catch(Exception e){
     // Preserve unreadable encrypted payload in dead-letter instead of crashing the entire queue batch.
     String id=c.getString(0);
     JSONObject stub=new JSONObject();
     stub.put("queueId",id);
     stub.put("decryptError",true);
     stub.put("attempts",c.getInt(2));
     out.put(stub);
    }
   }
  }
  return out;
 }
 synchronized int ack(JSONArray ids){
  SQLiteDatabase db=getWritableDatabase();int removed=0;
  for(int i=0;i<ids.length();i++){
   String id=ids.optString(i,"");if(!id.isEmpty())removed+=db.delete("notification_queue","event_id=?",new String[]{id});
  }
  return removed;
 }
 synchronized JSONObject defer(JSONArray ids,String reason){
  SQLiteDatabase db=getWritableDatabase();
  int deferred=0,moved=0;
  long now=System.currentTimeMillis();
  String safeReason=(reason==null?"unparsed":reason).trim();
  if(safeReason.length()>120)safeReason=safeReason.substring(0,120);
  for(int i=0;i<ids.length();i++){
   String id=ids.optString(i,"");
   if(id.isEmpty())continue;
   try(Cursor c=db.query("notification_queue",new String[]{"payload","created_at","attempts"},"event_id=?",new String[]{id},null,null,null)){
    if(!c.moveToFirst())continue;
    String payload=c.getString(0);
    long createdAt=c.getLong(1);
    int attempts=c.getInt(2)+1;
    if(attempts>=MAX_ATTEMPTS){
     ContentValues dl=new ContentValues();
     dl.put("event_id",id);
     dl.put("payload",payload);
     dl.put("created_at",createdAt);
     dl.put("moved_at",now);
     dl.put("reason",safeReason);
     db.insertWithOnConflict("notification_dead_letter",null,dl,SQLiteDatabase.CONFLICT_REPLACE);
     db.delete("notification_queue","event_id=?",new String[]{id});
     moved++;
    }else{
     ContentValues cv=new ContentValues();
     cv.put("attempts",attempts);
     cv.put("last_error",safeReason);
     db.update("notification_queue",cv,"event_id=?",new String[]{id});
     deferred++;
    }
   }
  }
  if(moved>0){
   // Keep encrypted dead-letter table bounded so unparseable noise never fills device storage.
   db.execSQL("DELETE FROM notification_dead_letter WHERE event_id IN (SELECT event_id FROM notification_dead_letter ORDER BY moved_at DESC LIMIT -1 OFFSET "+MAX_DEAD_LETTER+")");
  }
  JSONObject r=new JSONObject();
  try{r.put("deferred",deferred);r.put("deadLettered",moved);}catch(Exception ignored){}
  return r;
 }
 synchronized int deadLetterCount(){
  try(Cursor c=getReadableDatabase().rawQuery("SELECT COUNT(*) FROM notification_dead_letter",null)){
   return c.moveToFirst()?c.getInt(0):0;
  }
 }
 private static SecretKey key()throws Exception{
  KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
  if(ks.containsAlias(ALIAS))return (SecretKey)ks.getKey(ALIAS,null);
  KeyGenerator gen=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
  gen.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
   .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
   .setKeySize(256).setRandomizedEncryptionRequired(true).build());
  return gen.generateKey();
 }
 private static String encrypt(String plain)throws Exception{
  Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,key());
  byte[] encrypted=cipher.doFinal(plain.getBytes(StandardCharsets.UTF_8));
  return Base64.encodeToString(cipher.getIV(),Base64.NO_WRAP)+":"+Base64.encodeToString(encrypted,Base64.NO_WRAP);
 }
 private static String decrypt(String packed)throws Exception{
  String[] parts=packed.split(":",2);if(parts.length!=2)throw new IllegalArgumentException("Invalid encrypted queue item");
  byte[] iv=Base64.decode(parts[0],Base64.NO_WRAP),ciphertext=Base64.decode(parts[1],Base64.NO_WRAP);
  Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,iv));
  return new String(cipher.doFinal(ciphertext),StandardCharsets.UTF_8);
 }
}
