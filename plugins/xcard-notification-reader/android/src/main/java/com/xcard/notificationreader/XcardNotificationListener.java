package com.xcard.notificationreader;

import android.app.Notification;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.os.Bundle;
import java.security.MessageDigest;
import org.json.JSONObject;

public class XcardNotificationListener extends NotificationListenerService {
 @Override public void onNotificationPosted(StatusBarNotification sbn) {
  if(sbn==null||sbn.getPackageName()==null)return;
  String pkg=sbn.getPackageName().toLowerCase();
  if(!(pkg.contains("nbu.paisa")||pkg.contains("googlepay")||pkg.contains("phonepe")||pkg.contains("one97.paytm")||pkg.contains("paytm")||pkg.contains("bhim")||pkg.contains("amazonpay")||pkg.contains("mobikwik")||pkg.contains("freecharge")||pkg.contains("hdfc")||pkg.contains("sbi")||pkg.contains("icici")||pkg.contains("axis")||pkg.contains("kotak")||pkg.contains("pnb")||pkg.contains("unionbank")||pkg.contains("canarabank")||pkg.contains("bankofbaroda")||pkg.contains("idfc")||pkg.contains("messaging")||pkg.contains("android.mms")||pkg.contains("miui.mms")))return;
  Notification n=sbn.getNotification(); if(n==null||n.extras==null)return;
  Bundle b=n.extras; CharSequence tc=b.getCharSequence(Notification.EXTRA_TITLE),bc=b.getCharSequence(Notification.EXTRA_TEXT);
  if(bc==null)bc=b.getCharSequence(Notification.EXTRA_BIG_TEXT);
  if(bc==null){CharSequence[] lines=b.getCharSequenceArray(Notification.EXTRA_TEXT_LINES);if(lines!=null&&lines.length>0){StringBuilder joined=new StringBuilder();for(CharSequence line:lines){if(joined.length()>0)joined.append(" ");joined.append(line);}bc=joined.toString();}}
  String title=tc==null?"":tc.toString(),body=bc==null?"":bc.toString();
  if(title.length()+body.length()==0)return;
  try {
   long postTime=sbn.getPostTime();
   String notificationKey=sbn.getKey()==null?"":sbn.getKey();
   JSONObject item=new JSONObject();
   item.put("packageName",sbn.getPackageName());item.put("title",title);item.put("text",body);
   item.put("postTime",postTime);item.put("notificationKey",notificationKey);
   item.put("eventId",eventId(sbn.getPackageName(),notificationKey,postTime,title,body));
   XcardNotificationStore.get(getApplicationContext()).insert(item);
   XcardNotificationReaderPlugin.signal();   // wake the web layer immediately; the queue is already durable
  } catch(Exception ignored) { }
 }
 private static String eventId(String pkg,String key,long time,String title,String body)throws Exception{
  String raw=pkg+"\n"+key+"\n"+time+"\n"+title+"\n"+body;
  byte[] digest=MessageDigest.getInstance("SHA-256").digest(raw.getBytes("UTF-8"));
  StringBuilder out=new StringBuilder("n:");
  for(byte b:digest)out.append(String.format(java.util.Locale.US,"%02x",b&0xff));
  return out.toString();
 }
}
