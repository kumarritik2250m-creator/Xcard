package com.xcard.keystore;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** AES-256-GCM encryption with a hardware-backed, non-exportable Android Keystore key. */
@CapacitorPlugin(name = "XcardKeystore")
public class XcardKeystorePlugin extends Plugin {
  private static final String ALIAS = "xcard_local_v1";

  private SecretKey key() throws Exception {
    KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
    ks.load(null);
    if (ks.containsAlias(ALIAS)) return (SecretKey) ks.getKey(ALIAS, null);
    KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
    g.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .setKeySize(256).build());
    return g.generateKey();
  }

  @PluginMethod
  public void encrypt(PluginCall call) {
    try {
      String t = call.getString("text", "");
      Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
      c.init(Cipher.ENCRYPT_MODE, key());
      byte[] iv = c.getIV(), ct = c.doFinal(t.getBytes(StandardCharsets.UTF_8));
      byte[] out = new byte[iv.length + ct.length];
      System.arraycopy(iv, 0, out, 0, iv.length);
      System.arraycopy(ct, 0, out, iv.length, ct.length);
      JSObject o = new JSObject();
      o.put("data", Base64.encodeToString(out, Base64.NO_WRAP));
      call.resolve(o);
    } catch (Exception e) { call.reject("encrypt failed"); }
  }

  @PluginMethod
  public void decrypt(PluginCall call) {
    try {
      byte[] in = Base64.decode(call.getString("data", ""), Base64.NO_WRAP);
      Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
      c.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, in, 0, 12));
      JSObject o = new JSObject();
      o.put("text", new String(c.doFinal(in, 12, in.length - 12), StandardCharsets.UTF_8));
      call.resolve(o);
    } catch (Exception e) { call.reject("decrypt failed"); }
  }
}
