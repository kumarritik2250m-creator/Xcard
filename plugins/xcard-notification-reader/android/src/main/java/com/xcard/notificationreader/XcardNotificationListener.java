package com.xcard.notificationreader;
import android.app.Notification;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.os.Bundle;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;
public class XcardNotificationListener extends NotificationListenerService {
 private static final String PREFS="xcard_payment_notifications";
 @Override public void onNotificationPosted(StatusBarNotification sbn) {
  if(sbn==null||sbn.getPackageName()==null)return;
  String pkg=sbn.getPackageName().toLowerCase();
  if(!(pkg.contains("google")||pkg.contains("phonepe")||pkg.contains("paytm")||pkg.contains("bhim")||pkg.contains("amazon")||pkg.contains("hdfc")||pkg.contains("sbi")||pkg.contains("icici")||pkg.contains("axis")||pkg.contains("kotak")||pkg.contains("bank")))return;
  Notification n=sbn.getNotification(); if(n==null||n.extras==null)return;
  Bundle b=n.extras; CharSequence tc=b.getCharSequence(Notification.EXTRA_TITLE),bc=b.getCharSequence(Notification.EXTRA_TEXT);
  if(bc==null)bc=b.getCharSequence(Notification.EXTRA_BIG_TEXT);
  String title=tc==null?"":tc.toString(),body=bc==null?"":bc.toString();
  if(title.length()+body.length()==0)return;
  try {
   JSONObject item=new JSONObject(); item.put("packageName",sbn.getPackageName()); item.put("title",title); item.put("text",body); item.put("postTime",sbn.getPostTime());
   SharedPreferences p=getSharedPreferences(PREFS,MODE_PRIVATE); JSONArray a;
   try{a=new JSONArray(p.getString("queue","[]"));}catch(Exception e){a=new JSONArray();}
   a.put(item); while(a.length()>80)a.remove(0); p.edit().putString("queue",a.toString()).apply();
  } catch(Exception ignored) {}
 }
}
