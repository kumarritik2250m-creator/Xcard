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
 @PluginMethod public void status(PluginCall call){
  JSObject r=new JSObject();r.put("enabled",hasAccess());call.resolve(r);
 }
 @PluginMethod public void openSettings(PluginCall call){
  try{getActivity().startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));call.resolve();}
  catch(Exception e){call.reject("Unable to open notification access settings",e);}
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
}
