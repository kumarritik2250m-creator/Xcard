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

# Enable Google sign-in in the Firebase authentication plugin.
if [ -f android/variables.gradle ] && ! grep -q 'rgcfaIncludeGoogle' android/variables.gradle; then
  sed -i '/^ext {/a\    rgcfaIncludeGoogle = true' android/variables.gradle
fi

echo "Android project ready."
