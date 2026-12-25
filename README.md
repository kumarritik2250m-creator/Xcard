<div align="center">

<img src="branding/banner.svg" alt="Xcard: your cards, banks and payments. Private by design." width="100%" />

**A private, offline-first manager for your cards, bank accounts and payments, with an AI assistant.**

Live card scanning · Automatic payment tracking · Voice alerts · Xora AI · Encrypted cloud backup

![Platform](https://img.shields.io/badge/platform-Android-3DDC84?logo=android&logoColor=white)
![Capacitor](https://img.shields.io/badge/Capacitor-8-119EFF?logo=capacitor&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-Auth%20%2B%20Firestore-FFCA28?logo=firebase&logoColor=black)
![ML Kit](https://img.shields.io/badge/ML%20Kit-on--device%20OCR-4285F4?logo=google&logoColor=white)
![Gemini](https://img.shields.io/badge/Xora%20AI-Gemini-8E75B2?logo=googlegemini&logoColor=white)
![Tests](https://img.shields.io/badge/tests-node%3Atest-339933?logo=nodedotjs&logoColor=white)

</div>

<p align="center">
  <a href="#overview">Overview</a> ·
  <a href="#xora-ai">Xora AI</a> ·
  <a href="#payment-alerts">Payment alerts</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="#testing">Testing</a> ·
  <a href="docs/SECURITY.md">Security</a>
</p>

---

## Overview

Xcard keeps your debit/credit cards, bank accounts and money movements in one place, on your phone first. Everything works without internet; when you are online, changes sync to your own Google account in Firebase, with sensitive fields **encrypted on the device before upload**.

| | |
|---|---|
| **Opening animation** | The Xcard logo draws itself on launch (about 2 seconds, tap to skip); the unlock prompt follows it |
| **Cards & banks** | Visa, Mastercard, RuPay and Amex detection, carousel UI, custom extra fields, one-tap copy, search |
| **Live scanner** | Camera auto-captures the 16-digit number (Luhn + network check), expiry and name; gallery upload as fallback |
| **Sign-in** | Email and password (with reset), phone OTP or Google |
| **Payment tracking** | Reads UPI, bank and SMS notifications into a durable queue; the same payment from app and SMS is recorded once |
| **Payment alerts** | Lock-screen notification and spoken alert in English or Hindi, with separate credit and debit sound switches |
| **Xora AI** | Ask about spending in text or voice; answers as summaries, charts and transaction lists |
| **Reports** | Pick a date range, see income, expense and categories, share a PDF or CSV statement |
| **Gmail sync** | Optional read-only access detects bank transaction emails (Cloudflare Worker, no Firebase paid plan) |
| **Security** | Biometric / device-PIN lock after 2 minutes in the background, Android Keystore and AES-GCM encryption |
| **Reliability** | Offline-first, retrying sync with backoff and jitter, conflict-safe merging |

## Xora AI

Xora opens from the button beside the bottom navigation. It can read your recent transactions, list saved cards and banks (last four digits only), summarise the current month and add a manual transaction **after you confirm it**.

Xora is online-only and runs on Google Gemini through the Cloudflare Worker. Each question sends your message plus context to it: up to 60 recent transactions (amount, category, person or merchant, bank name, reference, date) and each card's and bank's last four digits. Full card numbers, CVV and full account numbers are not part of that context. Anything you type into the chat is sent as written.

## Payment alerts

Turn these on in **Profile → Payment Notifications**. A native listener can alert and speak while the app is closed, and replay protection stops old or re-posted notifications from alerting again. A **Test alert** button previews your settings.

## Architecture

```mermaid
flowchart LR
  subgraph Device
    UI["index.html<br/>UI + state (localStorage)"] --> N["src/native.js<br/>Capacitor bridge"]
    N --> KS["Keystore plugin<br/>AES-256-GCM at rest"]
    N --> SC["Scanner plugin<br/>CameraX + ML Kit"]
    N --> NR["Notification plugin<br/>durable SQLite queue"]
    N --> SY["sync-core / ledger<br/>pure, unit-tested logic"]
    N --> TTS["TTS plugin<br/>voice alerts"]
    UI --> XO["src/xora.js<br/>assistant sheet"]
  end
  N -- "encrypted payload" --> FS[("Firestore<br/>users/{uid}/…")]
  N <-- "sign-in" --> AU["Firebase Auth"]
  XO --> W["Cloudflare Worker<br/>Xora + Gmail sync"]
  W --> G["Gemini API"]
  W <--> GM["Gmail API"]
  W --> D1[("D1")]
```

More detail: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · security model: [`docs/SECURITY.md`](docs/SECURITY.md).

## Tech stack

- **App:** vanilla JS single-page UI, [Vite](https://vite.dev), [Capacitor](https://capacitorjs.com)
- **Native:** Java plugins (CameraX, ML Kit text recognition, NotificationListenerService, TextToSpeech, SQLite, Android Keystore)
- **Backend:** Firebase Authentication and Cloud Firestore; Cloudflare Worker (D1) for Gmail sync and Xora AI (Gemini)
- **Crypto:** Web Crypto API (AES-GCM, PBKDF2 250k iterations) in the app, hardware-backed Keystore on device
- **CI:** GitHub Actions runs tests and builds a debug APK; pushes to `main` publish it to GitHub Releases

## Project layout

```
index.html                 UI, state, rendering
src/native.js              Capacitor bridge: lock, login, sync, notifications, scanner
src/sync-core.js           Backoff + jitter, conflict-safe merge, sync state
src/xora.js                Xora AI sheet, voice input, in-app tools
src/report-export.js       CSV and PDF statements
src/report-download.js     Save / share a statement
src/ledger.js              Exact (integer paise) totals, reports, duplicate rules
src/payment-engine.js      Notification / SMS parsing and idempotent merge
src/vault.js               Client-side AES-GCM helpers
plugins/xcard-scanner      Live card scanner (CameraX + ML Kit)
plugins/xcard-tts                   Native text-to-speech
plugins/xcard-keystore     Android Keystore encryption
plugins/xcard-notification-reader   Notification listener with durable queue
cloudflare/gmail-worker    Gmail sync + Xora backend
tests/                     Unit tests (node:test)
tools/                     Java checks for the native parser and alert guard
firestore.rules            Per-user data isolation
.github/workflows          APK build + tests
```

## Getting started

Prerequisites: Node 22+, JDK 21, Android SDK (or just push to GitHub and let CI build).

```bash
git clone <this repo> && cd Xcard
./setup.sh              # install deps, build web assets, create + sync the Android project
npm test                # run unit tests
npm run open            # open in Android Studio, then Run / Build APK
```

No local tooling? Push to GitHub: the **Build APK** workflow publishes the APK under **Releases**.

### Firebase (one time)

1. Create a Firebase project and enable **Authentication → Email/Password, Phone and Google**.
2. Create a **Firestore** database and publish [`firestore.rules`](firestore.rules).
3. Add an **Android** app with package `com.xcard.app`, register the debug SHA-1/SHA-256 printed by CI, and place `google-services.json` in `android-config/`.
4. Put the Web config in `src/firebase-config.js`.

> Keep this repository **private** while real Firebase keys are committed, and never publish `google-services.json`.

## Xora AI setup

Deploy the Worker ([guide](cloudflare/gmail-worker/README.md)), then add your Gemini key:

```bash
cd cloudflare/gmail-worker
npx wrangler secret put GEMINI_API_KEY
```

The model is set by `GEMINI_MODEL` in `wrangler.toml`.

## Gmail automatic transaction sync

Optional and opt-in. Setup (Google OAuth, Worker secrets, deployment, Android deep link) is in [`GMAIL_SYNC_SETUP.md`](GMAIL_SYNC_SETUP.md). The privacy policy page is `public/privacy.html`.

## Testing

```bash
npm test
```

Covers exact money arithmetic, reports and reconciliation, duplicate rules (same payment vs. many identical payments), status transitions, payment/SMS parsing, card network detection, alert replay protection, transaction encryption, sync backoff and merge behaviour. Native plugins (scanner, Keystore, notification queue) are verified on device and through the CI build.

## Privacy & security at a glance

- Card numbers, CVV and account numbers are encrypted on the phone before they reach Firebase; the passphrase never leaves the device. Transaction history is encrypted the same way.
- Firestore rules restrict every document to its signed-in owner.
- Notification text is encrypted at rest in a local queue and removed only after it is safely saved.
- Xcard does not verify bank balances. Data leaves the phone for your Firebase project and, if you use them, your Cloudflare Worker (Gmail sync, Xora) and Google Gemini (Xora).

Details and known trade-offs (for example, CVV storage) are in [`docs/SECURITY.md`](docs/SECURITY.md).

## Roadmap

- [ ] Local database for very large transaction histories
- [ ] Notification-tap navigation to the matching transaction
- [ ] Android instrumented UI tests
- [ ] Optional end-to-end encryption of all synced fields

## Contributing

See [`CONTRIBUTING.md`](CONTRIBUTING.md). Small, focused pull requests with tests are preferred.

## License

Copyright © Ritik Kumar. All rights reserved. This is a private project; no license is granted to copy or redistribute it.
