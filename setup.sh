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
ICON_URL="https://raw.githubusercontent.com/kumarritik2250m-creator/Xcard/main/android-config/xcard-icon.png"
curl -fsSL "$ICON_URL" -o /tmp/xcard-icon.png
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
