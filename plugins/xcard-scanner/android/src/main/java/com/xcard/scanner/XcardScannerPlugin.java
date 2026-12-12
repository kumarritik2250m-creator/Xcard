package com.xcard.scanner;

import android.app.Activity;
import android.content.Intent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "XcardScanner")
public class XcardScannerPlugin extends Plugin {
  @PluginMethod
  public void scan(PluginCall call) {
    startActivityForResult(call, new Intent(getContext(), ScannerActivity.class), "done");
  }

  @ActivityCallback
  private void done(PluginCall call, ActivityResult r) {
    if (call == null) return;
    JSObject o = new JSObject();
    Intent d = r.getData();
    if (r.getResultCode() == Activity.RESULT_OK && d != null) {
      o.put("number", d.getStringExtra("number"));
      o.put("expiry", d.getStringExtra("expiry"));
      o.put("name", d.getStringExtra("name"));
    } else o.put("cancelled", true);
    call.resolve(o);
  }
}
