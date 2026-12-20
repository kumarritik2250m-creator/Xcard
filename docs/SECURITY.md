# Security model

## What is protected and how

| Data | At rest on phone | In Firebase |
|---|---|---|
| Card number, CVV, account number, extra fields | Android Keystore (AES-256-GCM, hardware-backed where available) | AES-GCM sealed with a key derived from your passphrase (PBKDF2, 250k iterations) |
| Cached passphrase-derived key | Wrapped with Keystore | n/a |
| Notification text (queue) | Keystore-encrypted SQLite | n/a |
| Other app data (names, balances, transactions) | App-private storage | Plain fields under your account only |

## Access control

`firestore.rules` allow a signed-in user to read and write only `users/{their uid}/**`.

## App lock

Biometric / device PIN. Locks after 2 minutes in the background or without interaction, not on a brief app switch.

## Known trade-offs

- **CVV is stored (encrypted) because the app is designed to keep it.** Payment-industry rules discourage storing CVV; remove the field if you need to be strictly compliant.
- Forgetting the passphrase makes the cloud secrets unrecoverable by design.
- Non-sensitive fields (balances, transactions) are not end-to-end encrypted in Firestore.
- This is a personal-use project and has not had an independent security audit.

## Reporting a vulnerability

Email the maintainer privately; do not open a public issue.

## Secrets hygiene

Never commit keystores for release signing, service-account keys or `.env` files. `google-services.json` and the web config belong only in a private repository.
