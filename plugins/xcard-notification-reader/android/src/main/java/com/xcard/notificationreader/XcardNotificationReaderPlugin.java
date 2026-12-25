package com.xcard.notificationreader;

import android.content.Intent;
import android.provider.Settings;
import android.text.TextUtils;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name="XcardNotificationReader")
public class XcardNotificationReaderPlugin extends Plugin {
 private static volatile XcardNotificationReaderPlugin instance;
 @Override public void load(){instance=this;}
 static void signal(){XcardNotificationReaderPlugin p=instance;if(p!=null)p.notifyListeners("payment",new JSObject());}
 private boolean hasAccess(){
  String enabled=Settings.Secure.getString(getContext().getContentResolver(),"enabled_notification_listeners");
  return !TextUtils.isEmpty(enabled)&&enabled.contains(getContext().getPackageName());
 }

 @PluginMethod public void setAlertPreferences(PluginCall call){
  try{
   SharedPreferences prefs=getContext().getSharedPreferences("xcard_native_alerts",android.content.Context.MODE_PRIVATE);
   String lang=call.getString("lang","en-IN");
   if(!"hi-IN".equals(lang))lang="en-IN";
   boolean saved=prefs.edit()
    .putBoolean("lockScreen",call.getBoolean("lockScreen",true))
    .putBoolean("voice",call.getBoolean("voice",true))
    .putBoolean("creditSound",call.getBoolean("creditSound",true))
    .putBoolean("debitSound",call.getBoolean("debitSound",true))
    .putString("lang",lang).commit();
   if(!saved)throw new Exception("Could not save native alert preferences");
   JSObject result=new JSObject();
   result.put("saved",true);
   call.resolve(result);
  }catch(Exception e){call.reject("Unable to save native alert preferences",e);}
 }
 @PluginMethod public void status(PluginCall call){
  JSObject r=new JSObject();
  r.put("enabled",hasAccess());
  try{r.put("deadLetterCount",XcardNotificationStore.get(getContext()).deadLetterCount());}catch(Exception ignored){}
  call.resolve(r);
 }
 @PluginMethod public void openSettings(PluginCall call){
  try{
   Intent intent=new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
   if(getActivity()!=null)getActivity().startActivity(intent);
   else{intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);getContext().startActivity(intent);}
   call.resolve();
  }catch(Exception e){call.reject("Unable to open notification access settings",e);}
 }
 @PluginMethod public void defer(PluginCall call){
  try{
   JSArray ids=call.getArray("ids");
   if(ids==null)ids=new JSArray();
   String reason=call.getString("reason","unparsed");
   JSONObject res=XcardNotificationStore.get(getContext()).defer(ids,reason);
   call.resolve(JSObject.fromJSONObject(res));
  }catch(Exception e){call.reject("Unable to defer unparsed notifications",e);}
 }
 private void migrateLegacyQueue(){
  SharedPreferences p=getContext().getSharedPreferences("xcard_payment_notifications",android.content.Context.MODE_PRIVATE);
  String raw=p.getString("queue",null);if(TextUtils.isEmpty(raw))return;
  try{
   JSONArray old=new JSONArray(raw);XcardNotificationStore store=XcardNotificationStore.get(getContext());
   for(int i=0;i<old.length();i++){
    JSONObject item=old.getJSONObject(i);
    if(!item.has("eventId")){
     String legacy=item.optString("packageName")+"|"+item.optLong("postTime")+"|"+item.optString("title")+"|"+item.optString("text");
     item.put("eventId","legacy:"+java.util.UUID.nameUUIDFromBytes(legacy.getBytes("UTF-8")).toString());
    }
    store.insert(item);
   }
   p.edit().remove("queue").commit();
  }catch(Exception ignored){ }
 }
 private void peekQueue(PluginCall call){
  try{
   migrateLegacyQueue();
   Integer requestedLimit=call.getInt("limit");
   int limit=requestedLimit==null?200:requestedLimit;
   if(limit<1)limit=200;if(limit>500)limit=500;
   JSONArray items=XcardNotificationStore.get(getContext()).peek(limit);
   JSArray out=new JSArray();
   for(int i=0;i<items.length();i++)out.put(JSObject.fromJSONObject(items.getJSONObject(i)));
   JSObject result=new JSObject();result.put("items",out);call.resolve(result);
  }catch(Exception e){call.reject("Unable to read the durable notification queue",e);}
 }
 @PluginMethod public void peek(PluginCall call){peekQueue(call);}
 // Kept for compatibility; queue entries are acknowledged separately after JS persistence.
 @PluginMethod public void drain(PluginCall call){peekQueue(call);}
 @PluginMethod public void ack(PluginCall call){
  try{
   JSArray ids=call.getArray("ids");
   if(ids==null)ids=new JSArray();
   int removed=XcardNotificationStore.get(getContext()).ack(ids);
   JSObject result=new JSObject();result.put("removed",removed);call.resolve(result);
  }catch(Exception e){call.reject("Unable to acknowledge processed notifications",e);}
 }
 @PluginMethod public void markAlertDone(PluginCall call){
  try{
   String alertKey=call.getString("alertKey","");
   boolean notifDone=call.getBoolean("notificationDone",false);
   boolean voiceDone=call.getBoolean("voiceDone",false);
   Long eventTimeObj=call.getLong("eventTime");
   long eventTime=eventTimeObj==null?0L:eventTimeObj;
   if(alertKey!=null && !alertKey.isEmpty() && (notifDone || voiceDone)){
    XcardNotificationStore.get(getContext()).markAlertChannelDone(alertKey,"",eventTime,notifDone,voiceDone);
   }
   JSObject result=new JSObject();result.put("saved",true);call.resolve(result);
  }catch(Exception e){call.reject("Unable to record alert delivery state",e);}
 }
}
