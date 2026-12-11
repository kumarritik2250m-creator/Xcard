# Xcard Android app (Capacitor + ML Kit + Firebase)

Ye wahi Xcard app hai, ab Android APK ke liye. Isme: ML Kit card scan (on-device), Google login (Firebase), fingerprint/face app lock, encrypted cloud backup.

## 1. Firebase setup (ek baar)
1. https://console.firebase.google.com par project banao (ya apna BarberGo wala use karo).
2. **Authentication > Sign-in method > Google** ko Enable karo.
3. **Firestore Database** banao, phir `firestore.rules` ka content Rules me paste karke Publish karo.
4. **Project settings > Your apps > Add app > Web (</>)** -> jo `firebaseConfig` mile use `src/firebase-config.js` me paste karo.
5. **Add app > Android**, package name `com.xcard.app`, SHA-1 daalo (neeche), phir `google-services.json` download karke `android/app/` me rakho.

SHA-1 nikalne ke liye (debug): `cd android && ./gradlew signingReport`. Play Store release ke liye release key ka SHA-1 bhi add karna hoga.

## 2. Build
```
./setup.sh          # npm install, plugins, android project, sync
npm run open        # Android Studio khulega -> Run ya Build > Build APK
```
Code badalne ke baad: `npm run sync`.

## 3. Kya kahan hai
- Scan: `@capacitor/camera` photo leta hai, `@capacitor-mlkit/text-recognition` text padhta hai, `parseCard()` (index.html) number (Luhn check), expiry aur naam nikalta hai.
- Login: `@capacitor-firebase/authentication` (native Google) -> Firebase JS SDK.
- App lock: `@aparajita/capacitor-biometric-auth`. Profile > App lock.
- Backup: Profile > Back up to cloud. Data phone par AES-GCM se encrypt hota hai, passphrase Firebase ko nahi bheji jaati. Passphrase bhool gaye to backup khul nahi sakta.

## Dhyan rakhein
- Ye code is session me build/run nahi hua (yahan Android SDK aur network nahi tha). Pehli baar chalane par chhoti dikkatein aa sakti hain, error bhejein to theek kar dunga.
- Scan 100% accurate guarantee nahi hai. Number Luhn se verify hota hai; verify na ho to field laal dikhta hai. CVC kabhi scan/save nahi hota.
- Local data localStorage me hai. Screenshot rokne ke liye `MainActivity` me `FLAG_SECURE` laga sakte hain (optional).


## Security, recovery, and CI validation

- New XCard vault passphrases must be at least 12 characters long.
- The passphrase is not stored by XCard. Keep it in a secure password manager; losing it means encrypted app backups cannot be decrypted.
- Existing saved data is migrated only after the vault is unlocked. Do not uninstall the app or clear app data until a successful encrypted backup has been confirmed.
- The current build is a debug/testing build, not a production release. Release signing, Android Keystore-backed key protection, Firebase rules deployment, and device migration testing are still required before distribution.

- CI runs the vault encryption tests and payment-engine tests on pull requests; the Android debug APK build is a separate validation step.
