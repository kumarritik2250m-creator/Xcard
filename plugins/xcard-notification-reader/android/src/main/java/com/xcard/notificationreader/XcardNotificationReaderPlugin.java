package com.xcard.notificationreader;
import android.content.Intent;
import android.provider.Settings;
import android.text.TextUtils;
import com.getcapacitor.*;
import org.json.JSONArray;
import com.getcapacitor.annotation.CapacitorPlugin;
@CapacitorPlugin(name="XcardNotificationReader")
public class XcardNotificationReaderPlugin extends Plugin {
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
 @PluginMethod public void drain(PluginCall call){
  JSArray out=new JSArray();
  JSONArray queued=XcardNotificationListener.drainQueue(getContext());
  for(int i=0;i<queued.length();i++)try{out.put(JSObject.fromJSONObject(queued.getJSONObject(i)));}catch(Exception ignored){}
  JSObject r=new JSObject();r.put("items",out);call.resolve(r);
 }
}