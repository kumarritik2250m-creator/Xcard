package com.xcard.notificationreader;
import android.app.Notification;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.os.Bundle;
import org.json.JSONArray;
import org.json.JSONObject;

public class XcardNotificationListener extends NotificationListenerService {
 private static final JSONArray QUEUE = new JSONArray();

 public static JSONArray drainQueue() {
  synchronized(QUEUE) {
   JSONArray out = new JSONArray();
   for (int i = 0; i < QUEUE.length(); i++) out.put(QUEUE.opt(i));
   while (QUEUE.length() > 0) QUEUE.remove(0);
   return out;
  }
 }

 @Override public void onNotificationPosted(StatusBarNotification sbn) {
  if(sbn==null||sbn.getPackageName()==null)return;
  String pkg=sbn.getPackageName().toLowerCase();
  if(!(pkg.contains("nbu.paisa")||pkg.contains("phonepe")||pkg.contains("one97.paytm")||pkg.contains("bhim")||pkg.contains("amazonpay")||pkg.contains("mobikwik")||pkg.contains("freecharge")||pkg.contains("hdfc")||pkg.contains("sbi")||pkg.contains("icici")||pkg.contains("axis")||pkg.contains("kotak")||pkg.contains("pnb")||pkg.contains("unionbank")||pkg.contains("canarabank")||pkg.contains("bankofbaroda")||pkg.contains("idfc")||pkg.contains("messaging")||pkg.contains("android.mms")||pkg.contains("miui.mms")))return;
  Notification n=sbn.getNotification(); if(n==null||n.extras==null)return;
  Bundle b=n.extras; CharSequence tc=b.getCharSequence(Notification.EXTRA_TITLE),bc=b.getCharSequence(Notification.EXTRA_TEXT);
  if(bc==null)bc=b.getCharSequence(Notification.EXTRA_BIG_TEXT);
  if(bc==null){CharSequence[] lines=b.getCharSequenceArray(Notification.EXTRA_TEXT_LINES);if(lines!=null&&lines.length>0){StringBuilder joined=new StringBuilder();for(CharSequence line:lines){if(joined.length()>0)joined.append(" ");joined.append(line);}bc=joined.toString();}}
  String title=tc==null?"":tc.toString(),body=bc==null?"":bc.toString();
  if(title.length()+body.length()==0)return;
  try {
   JSONObject item=new JSONObject(); item.put("packageName",sbn.getPackageName()); item.put("title",title); item.put("text",body); item.put("postTime",sbn.getPostTime());
   synchronized(QUEUE){QUEUE.put(item);while(QUEUE.length()>80)QUEUE.remove(0);}
  } catch(Exception ignored) {}
 }
}
