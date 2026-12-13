# XCard Gmail backend — Cloudflare Workers (Free plan)

This replaces the Firebase Cloud Functions Gmail backend. Firebase Authentication remains the app identity provider; Firebase Firestore/app backup and the existing encrypted transaction ledger are not changed.

## Cloudflare Free limits to keep in mind

Workers Free currently includes 100,000 requests/day, five Cron Triggers/account, and 10 ms CPU time per Worker/Cron invocation. D1 Free currently includes 5 million rows read/day and 100,000 rows written/day. Gmail mailbox size and Google Gmail API quotas still apply. The initial scan starts from the XCard account registration date and is deliberately incremental (up to 3 messages per scheduled run) so transactions can be retrieved in small pages while scanning continues. A large mailbox can still take time to finish. Monitor Cloudflare usage and Google API quota.

## 1. Create the D1 database

Install Wrangler and log in:

```sh
cd cloudflare/gmail-worker
npm install
npx wrangler login
npx wrangler d1 create xcard-gmail
```

Copy the returned database_id into wrangler.toml, replacing `REPLACE_WITH_D1_DATABASE_ID`. Also replace `REPLACE_WITH_YOUR_SUBDOMAIN` in GOOGLE_REDIRECT_URI with the workers.dev subdomain shown in your Cloudflare account.

Create tables:

```sh
npx wrangler d1 migrations apply xcard-gmail --remote
```

## 2. Add Worker secrets

Use Wrangler; values are prompted securely and are not committed:

```sh
npx wrangler secret put GMAIL_CLIENT_ID
npx wrangler secret put GMAIL_CLIENT_SECRET
npx wrangler secret put GMAIL_STATE_SECRET
npx wrangler secret put GMAIL_TOKEN_ENCRYPTION_KEY
```

- GMAIL_CLIENT_ID / GMAIL_CLIENT_SECRET: Google OAuth Web application client.
- GMAIL_STATE_SECRET: a new random long secret (for example `openssl rand -hex 32`).
- GMAIL_TOKEN_ENCRYPTION_KEY: a new base64-encoded 32-byte key (for example `openssl rand -base64 32`).

Never reuse values exposed in screenshots. Never commit secret values.

## 3. Google OAuth redirect

In Google Cloud Console, enable Gmail API and set the OAuth Web client Authorized redirect URI to the exact GOOGLE_REDIRECT_URI from wrangler.toml. Keep the read-only scope: `https://www.googleapis.com/auth/gmail.readonly`.

## 4. Deploy

```sh
npx wrangler deploy
```

The Worker URL will be printed by Wrangler. Copy the exact workers.dev URL. The OAuth redirect URI must match the deployed URL + `/gmailOAuthCallback`.

## 5. Point the Android app at the Worker

In `src/native.js`, change GMAIL_API to the exact deployed Worker origin (without a trailing slash), then rebuild the APK:

```js
const GMAIL_API = "https://YOUR-WORKER.YOUR-SUBDOMAIN.workers.dev";
```

Commit that app change and run the existing Android APK workflow.

## 6. Verify

- Open `https://YOUR-WORKER.YOUR-SUBDOMAIN.workers.dev/gmailConnectionStatus` in a browser; it should return a JSON authentication error, not a Cloudflare 404.
- Connect Gmail from XCard Profile and approve read-only access.
- Check the Worker logs and D1 rows. The Cron Trigger runs every 5 minutes (UTC); the initial scan and incremental Gmail history sync continue while the app is closed.

## Important implementation note

Only allowlisted bank sender domains are parsed; non-bank newsletters and investment digests are ignored. The scheduled handler processes one connected mailbox per tick, with up to 3 messages per run. This first free-tier version is suitable for a single XCard account. Multi-account fairness/queueing should be added before opening this backend to many users. Cloudflare free limits and Gmail API quotas can change; monitor usage. Gmail OAuth External apps in Testing can have refresh tokens expire after 7 days. Production Gmail restricted-scope verification may be required before public distribution.


After updating an existing deployment, apply the new three-month history-window migration with `npx wrangler d1 migrations apply xcard-gmail --remote`, then deploy the Worker again.
