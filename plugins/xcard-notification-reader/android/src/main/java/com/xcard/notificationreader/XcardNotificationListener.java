package com.xcard.notificationreader;

import android.app.Notification;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.os.Bundle;
import android.os.Parcelable;
import java.security.MessageDigest;
import org.json.JSONObject;

/** Captures only notifications from the payment/banking allowlist. */
public class XcardNotificationListener extends NotificationListenerService {
 @Override public void onNotificationPosted(StatusBarNotification sbn) {
  if(sbn==null||sbn.getPackageName()==null)return;
  String pkg=sbn.getPackageName().toLowerCase();
  if(!(pkg.contains("nbu.paisa")||pkg.contains("googlepay")||pkg.contains("phonepe")||pkg.contains("one97.paytm")||pkg.contains("paytm")||pkg.contains("bhim")||pkg.contains("amazonpay")||pkg.contains("mobikwik")||pkg.contains("freecharge")||pkg.contains("hdfc")||pkg.contains("sbi")||pkg.contains("icici")||pkg.contains("axis")||pkg.contains("kotak")||pkg.contains("pnb")||pkg.contains("unionbank")||pkg.contains("canarabank")||pkg.contains("bankofbaroda")||pkg.contains("idfc")||pkg.contains("messaging")||pkg.contains("android.mms")||pkg.contains("miui.mms")))return;
  Notification n=sbn.getNotification(); if(n==null||n.extras==null)return;
  Bundle b=n.extras;
  String title=value(b,Notification.EXTRA_TITLE);
  StringBuilder body=new StringBuilder();
  append(body,value(b,Notification.EXTRA_TEXT));
  append(body,value(b,Notification.EXTRA_BIG_TEXT));
  append(body,value(b,Notification.EXTRA_SUB_TEXT));
  append(body,value(b,Notification.EXTRA_SUMMARY_TEXT));
  append(body,value(b,Notification.EXTRA_CONVERSATION_TITLE));
  CharSequence[] lines=b.getCharSequenceArray(Notification.EXTRA_TEXT_LINES);
  if(lines!=null)for(CharSequence line:lines)append(body,line==null?"":line.toString());
  // Messaging-style notifications may keep the actual SMS text in message bundles.
  Parcelable[] messages=b.getParcelableArray(Notification.EXTRA_MESSAGES);
  if(messages!=null)for(Parcelable message:messages){
   if(message instanceof Bundle){Bundle item=(Bundle)message;append(body,value(item,"text"));}
  }
  if(n.tickerText!=null)append(body,n.tickerText.toString());
  String text=body.toString();
  if(title.length()+text.length()==0)return;
  try {
   long postTime=sbn.getPostTime();
   String notificationKey=sbn.getKey()==null?"":sbn.getKey();
   JSONObject item=new JSONObject();
   item.put("packageName",sbn.getPackageName());item.put("title",title);item.put("text",text);
   item.put("postTime",postTime);item.put("notificationKey",notificationKey);
   item.put("eventId",eventId(sbn.getPackageName(),notificationKey,postTime,title,text));
   XcardNotificationStore.get(getApplicationContext()).insert(item);
  } catch(Exception ignored) { }
 }
 private static String value(Bundle b,String key){
  CharSequence v=b==null?null:b.getCharSequence(key);
  return v==null?"":v.toString();
 }
 private static void append(StringBuilder out,String value){
  if(value==null||value.trim().isEmpty())return;
  if(out.length()>0&&!out.toString().endsWith(" "))out.append(" ");
  out.append(value.trim());
 }
 private static String eventId(String pkg,String key,long time,String title,String body)throws Exception{
  String raw=pkg+"\n"+key+"\n"+time+"\n"+title+"\n"+body;
  byte[] digest=MessageDigest.getInstance("SHA-256").digest(raw.getBytes("UTF-8"));
  StringBuilder out=new StringBuilder("n:");
  for(byte b:digest)out.append(String.format(java.util.Locale.US,"%02x",b&0xff));
  return out.toString();
 }
}
