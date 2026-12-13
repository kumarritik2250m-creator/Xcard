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
 private static final int VERSION=1;
 private static final String ALIAS="xcard.notification.queue.v1";
 private static XcardNotificationStore instance;
 static synchronized XcardNotificationStore get(Context context){
  if(instance==null)instance=new XcardNotificationStore(context.getApplicationContext());
  return instance;
 }
 private XcardNotificationStore(Context context){super(context,DB,null,VERSION);}
 @Override public void onCreate(SQLiteDatabase db){
  db.execSQL("CREATE TABLE notification_queue (event_id TEXT PRIMARY KEY NOT NULL, payload TEXT NOT NULL, created_at INTEGER NOT NULL)");
  db.execSQL("CREATE INDEX notification_queue_created ON notification_queue(created_at)");
 }
 @Override public void onUpgrade(SQLiteDatabase db,int oldVersion,int newVersion){ }
 synchronized void insert(JSONObject item)throws Exception{
  String id=item.optString("eventId","");
  if(id.isEmpty())throw new IllegalArgumentException("Missing notification event ID");
  ContentValues values=new ContentValues();values.put("event_id",id);
  values.put("payload",encrypt(item.toString()));values.put("created_at",item.optLong("postTime",System.currentTimeMillis()));
  getWritableDatabase().insertWithOnConflict("notification_queue",null,values,SQLiteDatabase.CONFLICT_IGNORE);
 }
 synchronized JSONArray peek(int limit)throws Exception{
  JSONArray out=new JSONArray();
  try(Cursor c=getReadableDatabase().query("notification_queue",new String[]{"event_id","payload"} ,null,null,null,null,"created_at ASC",String.valueOf(limit))){
   while(c.moveToNext()){
    JSONObject item=new JSONObject(decrypt(c.getString(1)));
    item.put("queueId",c.getString(0));out.put(item);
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
