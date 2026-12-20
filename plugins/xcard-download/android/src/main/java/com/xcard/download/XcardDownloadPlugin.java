package com.xcard.download;

import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.OutputStream;

@CapacitorPlugin(name = "XcardDownload")
public class XcardDownloadPlugin extends Plugin {
  @PluginMethod
  public void save(PluginCall call) {
    String filename = call.getString("filename");
    String mimeType = call.getString("mimeType", "application/octet-stream");
    String encoded = call.getString("data");
    if (filename == null || filename.trim().isEmpty() || encoded == null || encoded.isEmpty()) {
      call.reject("A filename and file data are required.");
      return;
    }
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
      call.reject("Android 10 or later is required for secure Downloads saving.");
      return;
    }
    Uri uri = null;
    try {
      byte[] bytes = Base64.decode(encoded, Base64.DEFAULT);
      ContentValues values = new ContentValues();
      values.put(MediaStore.Downloads.DISPLAY_NAME, filename);
      values.put(MediaStore.Downloads.MIME_TYPE, mimeType);
      values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/XCard");
      values.put(MediaStore.Downloads.IS_PENDING, 1);
      uri = getContext().getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
      if (uri == null) throw new IllegalStateException("Android could not create the download file.");
      try (OutputStream stream = getContext().getContentResolver().openOutputStream(uri, "w")) {
        if (stream == null) throw new IllegalStateException("Android could not open the download file.");
        stream.write(bytes);
        stream.flush();
      }
      ContentValues complete = new ContentValues();
      complete.put(MediaStore.Downloads.IS_PENDING, 0);
      getContext().getContentResolver().update(uri, complete, null, null);
      JSObject result = new JSObject();
      result.put("saved", true);
      result.put("filename", filename);
      result.put("location", "Downloads/XCard");
      call.resolve(result);
    } catch (Exception error) {
      if (uri != null) getContext().getContentResolver().delete(uri, null, null);
      call.reject("Could not save statement to Downloads: " + error.getMessage(), error);
    }
  }
}
