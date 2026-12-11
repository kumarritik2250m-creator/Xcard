package com.xcard.notificationreader;
import android.content.Intent;
import android.provider.Settings;
import android.text.TextUtils;
import android.content.SharedPreferences;
import org.json.JSONArray;
import com.getcapacitor.*;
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
  SharedPreferences p=getContext().getSharedPreferences("xcard_payment_notifications",android.content.Context.MODE_PRIVATE);
  String raw=p.getString("queue","[]");p.edit().remove("queue").apply();JSArray out=new JSArray();
  try{JSONArray a=new JSONArray(raw);for(int i=0;i<a.length();i++)out.put(JSObject.fromJSONObject(a.getJSONObject(i)));}
  catch(Exception ignored){}
  JSObject r=new JSObject();r.put("items",out);call.resolve(r);
 }
}