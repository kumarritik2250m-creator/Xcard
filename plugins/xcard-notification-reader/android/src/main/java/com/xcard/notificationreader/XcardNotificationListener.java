package com.xcard.notificationreader;

import android.app.Notification;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import org.json.JSONArray;
import org.json.JSONObject;\nimport java.util.Locale;

public class XcardNotificationListener extends NotificationListenerService {
 private static final String PREFS = "xcard_payment_notifications";
 private static final String QUEUE_KEY = "queue";
 private static final int MAX_QUEUE = 150;
 private static final Object LOCK = new Object();

 private static JSONArray readQueue(Context context) {
  SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
  String raw = prefs.getString(QUEUE_KEY, "[]");
  try { return new JSONArray(raw); } catch (Exception ignored) { return new JSONArray(); }
 }

 public static JSONArray drainQueue(Context context) {
  synchronized (LOCK) {
   JSONArray out = readQueue(context);
   context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    .edit().putString(QUEUE_KEY, "[]").commit();
   return out;
  }
 }

 private static boolean paymentLike(String title, String body) {\n  String text = (title + " " + body).toLowerCase(Locale.ROOT);\n  boolean keyword = text.matches("(?s).*(paid|payment|debited|credited|received|sent|transferred|upi|utr|rrn|transaction successful|payment failed|payment pending).*");\n  boolean amount = text.contains("₹") || text.contains("inr") || text.matches("(?s).*\\\\brs\\\\.?\\\\s*[0-9,]+(?:\\\\.[0-9]{1,2})?.*");\n  return keyword && amount;\n }\n\n private static boolean supportedPackage(String pkg) {
  String p = pkg.toLowerCase();
  return p.contains("nbu.paisa") || p.contains("googlepay") || p.contains("gpay")
   || p.contains("phonepe") || p.contains("one97.paytm") || p.contains("paytm")
   || p.contains("bhim") || p.contains("amazonpay") || p.contains("mobikwik")
   || p.contains("freecharge") || p.contains("hdfc") || p.contains("sbi")
   || p.contains("icici") || p.contains("axis") || p.contains("kotak")
   || p.contains("pnb") || p.contains("unionbank") || p.contains("canarabank")
   || p.contains("bankofbaroda") || p.contains("idfc") || p.contains("messaging")
   || p.contains("android.mms") || p.contains("miui.mms");
 }

 @Override public void onNotificationPosted(StatusBarNotification sbn) {
  if (sbn == null || sbn.getPackageName() == null || sbn.getNotification() == null) return;
  String pkg = sbn.getPackageName();
  if (!supportedPackage(pkg)) return;
  Notification n = sbn.getNotification();
  if (n.extras == null) return;
  Bundle b = n.extras;
  CharSequence tc = b.getCharSequence(Notification.EXTRA_TITLE);
  CharSequence bc = b.getCharSequence(Notification.EXTRA_TEXT);
  if (bc == null) bc = b.getCharSequence(Notification.EXTRA_BIG_TEXT);
  if (bc == null) {
   CharSequence[] lines = b.getCharSequenceArray(Notification.EXTRA_TEXT_LINES);
   if (lines != null && lines.length > 0) {
    StringBuilder joined = new StringBuilder();
    for (CharSequence line : lines) {
     if (joined.length() > 0) joined.append(" ");
     joined.append(line);
    }
    bc = joined.toString();
   }
  }
  String title = tc == null ? "" : tc.toString();
  String body = bc == null ? "" : bc.toString();
  if (title.trim().isEmpty() && body.trim().isEmpty()) return;\n  if (!paymentLike(title, body)) return;
  try {
   JSONObject item = new JSONObject();
   item.put("packageName", pkg);
   item.put("title", title);
   item.put("text", body);
   item.put("postTime", sbn.getPostTime());
   item.put("notificationId", sbn.getId());
   synchronized (LOCK) {
    JSONArray queue = readQueue(this);
    String fingerprint = pkg + "|" + sbn.getPostTime() + "|" + title + "|" + body;
    boolean duplicate = false;
    for (int i = 0; i < queue.length(); i++) {
     JSONObject old = queue.optJSONObject(i);
     if (old != null && fingerprint.equals(old.optString("packageName") + "|" + old.optLong("postTime") + "|" + old.optString("title") + "|" + old.optString("text"))) {
      duplicate = true; break;
     }
    }
    if (!duplicate) {
     queue.put(item);
     while (queue.length() > MAX_QUEUE) queue.remove(0);
     getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(QUEUE_KEY, queue.toString()).commit();
    }
   }
  } catch (Exception ignored) { }
 }
}
