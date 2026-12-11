#!/usr/bin/env bash
# Run once on a computer with Node 20+, Java 17+ and Android Studio installed.
set -ex
npm install --legacy-peer-deps
npm install --legacy-peer-deps @capacitor/core @capacitor/cli @capacitor/android @capacitor/app @capacitor/camera \
  @capacitor-mlkit/text-recognition @capacitor-firebase/authentication @aparajita/capacitor-biometric-auth firebase
npm run build
[ -d android ] || npx cap add android
# enable Google sign-in in the Firebase auth plugin
grep -q rgcfaIncludeGoogle android/variables.gradle || sed -i '/^ext {/a\    rgcfaIncludeGoogle = true' android/variables.gradle
npx cap sync android
echo "Android project ready."
