# Security model

## What is protected and how

| Data | At rest on phone | In Firebase |
|---|---|---|
| Card number, CVV, account number, extra fields | Android Keystore (AES-256-GCM, hardware-backed where available) | AES-GCM sealed with a key derived from your passphrase (PBKDF2, 250k iterations) |
| Cached passphrase-derived key | Wrapped with Keystore | n/a |
| Notification text (queue) | Keystore-encrypted SQLite | n/a |
| Transaction history | App-private storage | AES-GCM sealed, same key |
| Other app data (names, balances) | App-private storage | Plain fields under your account only |

## Access control

`firestore.rules` allow a signed-in user to read and write only `users/{their uid}/**`.

## App lock

Biometric / device PIN. Locks after 2 minutes in the background, not on a brief app switch or foreground inactivity.

## Data sent to AI and Gmail services

- **Xora:** each question sends the message, chat history, up to 60 recent transactions (including person or merchant, bank name, reference) and card/bank last four digits to the Cloudflare Worker and Google Gemini.
- **Gmail sync (opt-in):** read-only access; OAuth tokens and imported transactions are encrypted before storage in D1.

## Known trade-offs

- **CVV is stored (encrypted) because the app is designed to keep it.** Payment-industry rules discourage storing CVV; remove the field if you need to be strictly compliant.
- Forgetting the passphrase makes the cloud secrets unrecoverable by design.
- Balances and names are not end-to-end encrypted in Firestore.
- This is a personal-use project and has not had an independent security audit.

## Reporting a vulnerability

Email the maintainer privately; do not open a public issue.

## Secrets hygiene

Never commit keystores for release signing, service-account keys or `.env` files. `google-services.json` and the web config belong only in a private repository.
