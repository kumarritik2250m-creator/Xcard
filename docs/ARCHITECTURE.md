# Architecture

## Layers

| Layer | Responsibility |
|---|---|
| `index.html` | Single-page UI, one state object `S`, rendered from templates; actions via `data-act` event delegation |
| `src/native.js` | Runs only on Android (Capacitor). App lock, sign-in, cloud sync, notification processing, scanner bridge |
| Pure modules (`sync-core`, `ledger`, `payment-engine`, `vault`) | No DOM or platform APIs, fully unit-tested |
| `src/xora.js` | Xora AI sheet; runs account tools locally on `S` |
| `src/report-*.js` | CSV / PDF statements and sharing |
| Native plugins | Camera scanner, Keystore encryption, notification listener + durable queue, text-to-speech |
| `cloudflare/gmail-worker` | Gmail sync (cron, D1) and the `/xoraAgent` Gemini proxy |

## State and persistence

1. UI mutates `S` and calls `save()`.
2. `persist()` writes `S` to `localStorage`. On Android, card numbers, CVV, account numbers and extra fields are stripped from the stored copy and sealed with an Android Keystore key. Plaintext is removed only after a verified encrypt/decrypt round trip; on any failure the app falls back to the previous storage instead of losing data.
3. `queueCloudSync()` marks local data *dirty* (persisted) and schedules a sync.

## Cloud sync

- Documents: `users/{uid}/appdata/main` (state + sealed secrets), `users/{uid}/transactions/main`, `users/{uid}/vault/main` (manual backup).
- A persistent dirty flag, retry with exponential backoff and jitter, and online/offline events drive `runSync()`.
- On startup, unsynced local changes are merged with the cloud copy (union by id, local wins). A non-empty local copy is never replaced by an empty cloud copy, and an empty phone never overwrites a non-empty backup.
- Only a genuinely expired session triggers re-login; rule or network errors just retry.

## Notification pipeline

`NotificationListenerService` → encrypted, durable SQLite queue (unique event id, no size cap) → signal to the web layer → batched parsing → idempotent merge into transactions → **ack** (queue rows deleted only after the data is persisted).

Identity of a transaction is its UTR/reference or its unique notification id. Amount and time alone are never used to merge payments, so many identical payments stay separate.

Native alerting (`XcardAlertGuard`) uses an install baseline and cross-source matching so old, re-posted or app + SMS duplicates do not alert twice.

## Xora AI

The app sends the message and a limited context to `/xoraAgent` with a Firebase ID token. Gemini may request a tool; the app runs it locally and returns the result. `add_transaction` needs user confirmation.

## Money

All totals use integer paise. Only **confirmed** transactions affect totals; detected/pending ones are shown separately; failed and reversed are excluded.

## Scanner

CameraX preview + ML Kit text recognition per frame, multi-frame voting on number/expiry/name, 16-digit Luhn-valid numbers only, early finish when all fields are confirmed.
