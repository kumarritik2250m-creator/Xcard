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
- Cloud sync: card numbers, CVV, bank account details, extra fields aur transaction history phone par AES-GCM se encrypt hote hain before Firestore upload. Passphrase Firebase ko nahi bheji jaati. Passphrase bhool gaye to encrypted cloud data khul nahi sakta.
- Privacy policy: `public/privacy.html` (published as `/privacy.html` on Firebase Hosting).

## Dhyan rakhein
- Ye code is session me build/run nahi hua (yahan Android SDK aur network nahi tha). Pehli baar chalane par chhoti dikkatein aa sakti hain, error bhejein to theek kar dunga.
- Scan 100% accurate guarantee nahi hai. Number Luhn se verify hota hai; verify na ho to field laal dikhta hai. CVC kabhi scan/save nahi hota.
- Local data localStorage me hai. Screenshot rokne ke liye `MainActivity` me `FLAG_SECURE` laga sakte hain (optional).


## Firebase Hosting: publish the privacy policy
1. Install Firebase CLI: `npm install -g firebase-tools`.
2. From the repository root run `firebase login`.
3. Confirm the selected project is `xpord-8a5e5` (`.firebaserc` already selects it).
4. Run `npm install` and `npm run build`. Vite copies `public/privacy.html` into `dist/privacy.html`.
5. Deploy the public site: `firebase deploy --only hosting`.
6. After successful deployment, verify `https://xpord-8a5e5.web.app/privacy.html` opens publicly. Use that exact URL in Google Auth Platform > Branding > Application privacy policy link. The app homepage can be `https://xpord-8a5e5.web.app/` once the hosting site is deployed.

Existing plaintext transaction records are read by the app's one-time migration path and rewritten as encrypted records on the next successful signed-in sync. Keep the app signed in and online until the sync status reports success. Do not manually delete Firestore documents during migration.

## Gmail transaction import (Android)

1. In Google Cloud Console, select the Firebase project used by XCard and enable the **Gmail API**.
2. Configure Google Auth Platform / OAuth consent screen. For an External app still in Testing, add the exact Gmail account that will be used on the phone under **Test users**. Publish/verify the consent screen as required before general public use; `gmail.readonly` is a restricted Gmail scope.
3. Confirm the Android OAuth client uses package `com.xcard.app` and the SHA-1 of the APK signing certificate. Keep the Web OAuth client in `google-services.json`; the build verifies the generated `default_web_client_id`.
4. Build and install the APK. In XCard Profile, choose **Import Gmail transactions** and approve the Google read-only access request.
5. XCard reads messages from the last 3 months. It does not send, delete or modify email and does not persist raw email bodies or OAuth access tokens. Transactions with no matching masked account suffix are still added as **Link account** / needs review; XCard never guesses which saved account they belong to.

If Gmail returns HTTP 403, check Gmail API enablement, OAuth consent-screen status, the test-user list and the Gmail scope. If Google sign-in returns no access token, verify the Android OAuth SHA-1 and Web client ID in the generated Google Services resources. Gmail access is separate from Firebase app sign-in.
