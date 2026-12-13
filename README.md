<div align="center">

<img src="branding/banner.svg" alt="Xcard: your cards, banks and payments. Private by design." width="100%" />

**A private, offline-first manager for your cards, bank accounts and payments.**

Live card scanning · Encrypted cloud backup · Biometric lock · Automatic payment tracking

![Platform](https://img.shields.io/badge/platform-Android-3DDC84?logo=android&logoColor=white)
![Capacitor](https://img.shields.io/badge/Capacitor-8-119EFF?logo=capacitor&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-Auth%20%2B%20Firestore-FFCA28?logo=firebase&logoColor=black)
![ML Kit](https://img.shields.io/badge/ML%20Kit-on--device%20OCR-4285F4?logo=google&logoColor=white)
![Tests](https://img.shields.io/badge/tests-node%3Atest-339933?logo=nodedotjs&logoColor=white)

</div>

<p align="center">
  <a href="#overview">Overview</a> ·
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
| **Cards & banks** | Carousel UI, unlimited items, custom extra fields, one-tap copy, search across every detail |
| **Live scanner** | Camera auto-captures the 16-digit number (Luhn + network check), expiry and name in a few seconds; gallery upload as fallback |
| **Gmail sync** | Optional read-only Gmail access detects bank transaction emails (Cloudflare Worker backend, no Firebase paid plan); polling pauses while the app is in the background |
| **Payments** | Reads UPI and bank notifications into a durable queue, parses them into transactions, reports by month, year and account |
| **Security** | Biometric / device-PIN lock with a 2-minute grace period, Android Keystore at-rest encryption, AES-GCM cloud encryption |
| **Reliability** | Offline-first, retrying sync with exponential backoff and jitter, conflict-safe merging, never overwrites data with an empty copy |

## Architecture

```mermaid
flowchart LR
  subgraph Device
    UI["index.html<br/>UI + state (localStorage)"] --> N["src/native.js<br/>Capacitor bridge"]
    N --> KS["Keystore plugin<br/>AES-256-GCM at rest"]
    N --> SC["Scanner plugin<br/>CameraX + ML Kit"]
    N --> NR["Notification plugin<br/>durable SQLite queue"]
    N --> SY["sync-core / ledger<br/>pure, unit-tested logic"]
  end
  N -- "encrypted payload" --> FS[("Firestore<br/>users/{uid}/…")]
  N <-- "Google sign-in" --> AU["Firebase Auth"]
```

More detail: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · security model: [`docs/SECURITY.md`](docs/SECURITY.md).

## Tech stack

- **App:** vanilla JS single-page UI, [Vite](https://vite.dev), [Capacitor](https://capacitorjs.com)
- **Native:** Java plugins (CameraX, ML Kit text recognition, NotificationListenerService, SQLite, Android Keystore)
- **Backend:** Firebase Authentication (Google) and Cloud Firestore; optional Cloudflare Worker (D1) for Gmail sync
- **Crypto:** Web Crypto API (AES-GCM, PBKDF2 250k iterations) in the app, hardware-backed Keystore on device
- **CI:** GitHub Actions builds a signed-consistent debug APK on every push

## Project layout

```
index.html                 UI, state, rendering
src/native.js              Capacitor bridge: lock, login, sync, notifications, scanner
src/sync-core.js           Backoff + jitter, conflict-safe merge, sync state
src/ledger.js              Exact (integer paise) totals, reports, duplicate rules
src/payment-engine.js      Notification / SMS parsing and idempotent merge
src/vault.js               Client-side AES-GCM helpers
plugins/xcard-scanner      Live card scanner (CameraX + ML Kit)
plugins/xcard-keystore     Android Keystore encryption
plugins/xcard-notification-reader   Notification listener with durable queue
tests/                     Unit tests (node:test)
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

No local tooling? Push to GitHub: the **Build APK** workflow produces an `Xcard-APK` artifact.

### Firebase (one time)

1. Create a Firebase project and enable **Authentication → Google**.
2. Create a **Firestore** database and publish [`firestore.rules`](firestore.rules).
3. Add an **Android** app with package `com.xcard.app`, register the debug SHA-1/SHA-256 printed by CI, and place `google-services.json` in `android-config/`.
4. Put the Web config in `src/firebase-config.js`.

> Keep this repository **private** while real Firebase keys are committed, and never publish `google-services.json`.

## Testing

```bash
npm test
```

Covers exact money arithmetic, reports and reconciliation, duplicate rules (same payment vs. many identical payments), status transitions, payment/SMS parsing, sync backoff and merge behaviour. Native plugins (scanner, Keystore, notification queue) are verified on device and through the CI build.

## Privacy & security at a glance

- Card numbers, CVV and account numbers are encrypted on the phone before they reach Firebase; the passphrase never leaves the device.
- Firestore rules restrict every document to its signed-in owner.
- Notification text is encrypted at rest in a local queue and removed only after it is safely saved.
- Xcard does not verify bank balances and never sends data to any server other than your own Firebase project.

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

## Gmail automatic transaction sync

Optional and opt-in. Setup (Google OAuth, Worker secrets, deployment, Android deep link) is in [`GMAIL_SYNC_SETUP.md`](GMAIL_SYNC_SETUP.md). The privacy policy page is `public/privacy.html`.
