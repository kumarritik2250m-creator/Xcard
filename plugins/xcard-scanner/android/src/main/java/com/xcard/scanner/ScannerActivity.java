package com.xcard.scanner;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.*;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.widget.*;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;
import androidx.camera.core.*;
import androidx.camera.core.Camera;
import androidx.camera.lifecycle.ProcessCameraProvider;
import androidx.camera.view.PreviewView;
import androidx.core.content.ContextCompat;
import com.google.android.gms.tasks.Tasks;
import com.google.common.util.concurrent.ListenableFuture;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import java.util.*;
import java.util.concurrent.*;

/** Live auto-capturing card scanner: camera preview + ML Kit OCR + multi-frame voting. */
public class ScannerActivity extends AppCompatActivity {
  private PreviewView pv;
  private TextView hint;
  private FrameLayout root;
  private View frame;
  private Camera camera;
  private TextRecognizer rec;
  private ExecutorService ex;
  private volatile boolean done = false, busy = false;
  private final Map<String, Integer> nums = new HashMap<>(), exps = new HashMap<>(), names = new HashMap<>();
  private long numAt = 0;
  private String curNum = "";

  private final androidx.activity.result.ActivityResultLauncher<String> permL =
      registerForActivityResult(new ActivityResultContracts.RequestPermission(), ok -> {
        if (ok) startCamera(); else { Toast.makeText(this, "Camera permission needed. Use Gallery instead.", Toast.LENGTH_LONG).show(); }
      });
  private final androidx.activity.result.ActivityResultLauncher<String> galL =
      registerForActivityResult(new ActivityResultContracts.GetContent(), this::fromGallery);

  private int dp(int v) { return (int) (v * getResources().getDisplayMetrics().density); }

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    rec = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
    ex = Executors.newSingleThreadExecutor();
    root = new FrameLayout(this);
    root.setBackgroundColor(Color.BLACK);
    pv = new PreviewView(this);
    pv.setScaleType(PreviewView.ScaleType.FILL_CENTER);
    root.addView(pv, new FrameLayout.LayoutParams(-1, -1));
    frame = new View(this) {
      @Override protected void onDraw(Canvas c) {
        int w = getWidth(), h = getHeight();
        float cw = w * 0.9f, ch = cw / 1.586f, l = (w - cw) / 2, t = (h - ch) / 2 - dp(30);
        RectF r = new RectF(l, t, l + cw, t + ch);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        int sc = c.saveLayer(0, 0, w, h, null);
        p.setColor(0xAA000000); c.drawRect(0, 0, w, h, p);
        p.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.CLEAR)); c.drawRoundRect(r, dp(14), dp(14), p);
        c.restoreToCount(sc);
        Paint s = new Paint(Paint.ANTI_ALIAS_FLAG); s.setStyle(Paint.Style.STROKE); s.setStrokeWidth(dp(3));
        s.setColor(curNum.isEmpty() ? 0xFFFFFFFF : 0xFF22C55E);
        c.drawRoundRect(r, dp(14), dp(14), s);
      }
    };
    frame.setLayerType(View.LAYER_TYPE_HARDWARE, null);
    root.addView(frame, new FrameLayout.LayoutParams(-1, -1));
    hint = new TextView(this);
    hint.setTextColor(Color.WHITE); hint.setTextSize(15); hint.setGravity(Gravity.CENTER);
    hint.setText("Place the card inside the frame");
    FrameLayout.LayoutParams hp = new FrameLayout.LayoutParams(-1, -2, Gravity.CENTER);
    hp.topMargin = dp(150); root.addView(hint, hp);
    root.addView(btn("✕", Gravity.TOP | Gravity.START, dp(16), dp(40), v -> finishCancel()));
    root.addView(btn("Torch", Gravity.TOP | Gravity.END, dp(16), dp(40), v -> {
      if (camera != null && camera.getCameraInfo().hasFlashUnit()) {
        Integer s = camera.getCameraInfo().getTorchState().getValue();
        camera.getCameraControl().enableTorch(s == null || s == TorchState.OFF);
      }
    }));
    root.addView(btn("Gallery", Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL, 0, dp(48), v -> galL.launch("image/*")));
    setContentView(root);
    if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) startCamera();
    else permL.launch(Manifest.permission.CAMERA);
  }

  private Button btn(String t, int grav, int m, int mb, View.OnClickListener l) {
    Button bt = new Button(this);
    bt.setText(t); bt.setTextColor(Color.WHITE); bt.setAllCaps(false);
    android.graphics.drawable.GradientDrawable g = new android.graphics.drawable.GradientDrawable();
    g.setColor(0x99000000); g.setCornerRadius(dp(24)); g.setStroke(dp(1), 0x66FFFFFF);
    bt.setBackground(g); bt.setPadding(dp(22), dp(8), dp(22), dp(8));
    bt.setOnClickListener(l);
    FrameLayout.LayoutParams p = new FrameLayout.LayoutParams(-2, dp(46), grav);
    p.setMargins(m, mb, m, mb);
    bt.setLayoutParams(p);
    return bt;
  }

  private void startCamera() {
    ListenableFuture<ProcessCameraProvider> f = ProcessCameraProvider.getInstance(this);
    f.addListener(() -> {
      try {
        ProcessCameraProvider cp = f.get();
        Preview pr = new Preview.Builder().build();
        pr.setSurfaceProvider(pv.getSurfaceProvider());
        ImageAnalysis ia = new ImageAnalysis.Builder()
            .setTargetResolution(new android.util.Size(1080, 1920))
            .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).build();
        ia.setAnalyzer(ex, this::analyze);
        cp.unbindAll();
        camera = cp.bindToLifecycle(this, CameraSelector.DEFAULT_BACK_CAMERA, pr, ia);
        try {
          camera.getCameraControl().setLinearZoom(0.15f);
        } catch (Exception ignored) {}
      } catch (Exception e) {
        Toast.makeText(this, "Camera not available", Toast.LENGTH_LONG).show();
      }
    }, ContextCompat.getMainExecutor(this));
  }

  @androidx.annotation.OptIn(markerClass = androidx.camera.core.ExperimentalGetImage.class)
  private void analyze(ImageProxy ip) {
    if (done || busy || ip.getImage() == null) { ip.close(); return; }
    busy = true;
    try {
      InputImage img = InputImage.fromMediaImage(ip.getImage(), ip.getImageInfo().getRotationDegrees());
      String text = Tasks.await(rec.process(img)).getText();
      vote(text, false);
    } catch (Exception ignored) {
    } finally { busy = false; ip.close(); }
  }

  private void fromGallery(Uri u) {
    if (u == null) return;
    hint.setText("Reading image…");
    ex.execute(() -> {
      try {
        String text = Tasks.await(rec.process(InputImage.fromFilePath(this, u))).getText();
        String n = CardParser.number(text);
        if (n.isEmpty()) { runOnUiThread(() -> hint.setText("No 16-digit card number found in image")); return; }
        finishOk(n, CardParser.expiry(text), CardParser.name(text));
      } catch (Exception e) { runOnUiThread(() -> hint.setText("Could not read image")); }
    });
  }

  private static String top(Map<String, Integer> m, int min) {
    String b = ""; int bv = 0;
    for (Map.Entry<String, Integer> e : m.entrySet()) if (e.getValue() > bv) { bv = e.getValue(); b = e.getKey(); }
    return bv >= min ? b : "";
  }

  private void vote(String text, boolean g) {
    String n = CardParser.number(text), e = CardParser.expiry(text), nm = CardParser.name(text);
    if (!n.isEmpty()) nums.merge(n, 1, Integer::sum);
    if (!e.isEmpty()) exps.merge(e, 1, Integer::sum);
    if (!nm.isEmpty()) names.merge(nm, 1, Integer::sum);
    String cn = top(nums, 2);
    if (cn.isEmpty()) return;
    long now = SystemClock.elapsedRealtime();
    if (curNum.isEmpty()) {
      curNum = cn; numAt = now;
      runOnUiThread(() -> { frame.invalidate(); hint.setText("Card found, hold steady…"); });
    }
    String ce = top(exps, 2), cm = top(names, 2);
    long since = now - numAt;
    boolean full = !ce.isEmpty() && !cm.isEmpty();
    if ((full && since > 250) || (!ce.isEmpty() && since > 1500) || since > 3200) {
      if (ce.isEmpty()) ce = top(exps, 1);
      if (cm.isEmpty()) cm = top(names, 1);
      finishOk(curNum, ce, cm);
    }
  }

  private synchronized void finishOk(String n, String e, String nm) {
    if (done) return; done = true;
    runOnUiThread(() -> {
      try { ((Vibrator) getSystemService(VIBRATOR_SERVICE)).vibrate(40); } catch (Exception ignored) {}
      Intent r = new Intent().putExtra("number", n).putExtra("expiry", e).putExtra("name", nm);
      setResult(RESULT_OK, r); finish();
    });
  }

  private void finishCancel() { done = true; setResult(RESULT_CANCELED); finish(); }
  @Override public void onBackPressed() { finishCancel(); }
  @Override protected void onDestroy() { done = true; super.onDestroy(); try { ex.shutdownNow(); rec.close(); } catch (Exception ignored) {} }
}
