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
