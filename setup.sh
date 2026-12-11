#!/usr/bin/env bash
# Reproducible Android setup for Xcard.
# Capacitor plugins and core packages are pinned in package.json.
set -euo pipefail

echo "Installing pinned Xcard dependencies..."
npm install --no-audit --no-fund

echo "Building Xcard web assets..."
npm run build

if [ ! -d android ]; then
  echo "Creating Android project..."
  npx cap add android
fi

echo "Syncing Capacitor plugins with Android..."
npx cap sync android

# Make XCard immersive: hide Android status and navigation bars while app is open.
python3 - <<'PY'
from pathlib import Path
import re
files = list(Path("android/app/src/main/java").rglob("MainActivity.java"))
if not files:
    raise SystemExit("Capacitor MainActivity.java not found")
p = files[0]
src = p.read_text()
if "hideXCardSystemBars" not in src:
    src = re.sub(r"(package [^;]+;)", r"\1\n\nimport android.os.Build;\nimport android.os.Bundle;\nimport android.view.View;\nimport android.view.WindowInsets;\n", src, count=1)
    methods = """
    private void hideXCardSystemBars() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().setDecorFitsSystemWindows(false);
            android.view.WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                controller.setSystemBarsBehavior(android.view.WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN |
                View.SYSTEM_UI_FLAG_HIDE_NAVIGATION |
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY |
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE |
                View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN |
                View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
            );
        }
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        hideXCardSystemBars();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideXCardSystemBars();
    }
"""
    src = re.sub(r"(public class MainActivity extends BridgeActivity\s*\{)", r"\1" + methods, src, count=1)
    p.write_text(src)
PY

# Install the approved monochrome X CARDS launcher icon on every Android density.
printf '%s' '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' | base64 -d > /tmp/xcard-icon.png
file /tmp/xcard-icon.png
for density in mdpi hdpi xhdpi xxhdpi xxxhdpi; do
  RES="android/app/src/main/res/mipmap-${density}"
  mkdir -p "$RES"
  cp /tmp/xcard-icon.png "$RES/ic_launcher.png"
  cp /tmp/xcard-icon.png "$RES/ic_launcher_round.png"
  cp /tmp/xcard-icon.png "$RES/ic_launcher_foreground.png"
done

# Enable Google sign-in in the Firebase authentication plugin.
if [ -f android/variables.gradle ] && ! grep -q 'rgcfaIncludeGoogle' android/variables.gradle; then
  sed -i '/^ext {/a\    rgcfaIncludeGoogle = true' android/variables.gradle
fi

echo "Android project ready."
