# XCard Gmail automatic transaction sync

**The Gmail backend now uses Cloudflare Workers + D1. Firebase Spark (Free) is sufficient; do not upgrade Firebase to Blaze.**

Follow the new setup guide:

[`cloudflare/gmail-worker/README.md`](cloudflare/gmail-worker/README.md)

## What remains unchanged

- Firebase Authentication still identifies the signed-in XCard user.
- Existing XCard local encryption and Firebase app backup remain unchanged.
- Gmail access remains read-only.
- OAuth refresh tokens and imported transaction payloads are encrypted before D1 storage.
- The app continues to merge imported transactions into its existing encrypted transaction ledger.
- The Worker scans historical Gmail in resumable batches and uses Gmail History API for future messages.
- A Cloudflare Cron Trigger runs every 5 minutes.

## Required setup

1. Create a Cloudflare account and enable Workers on its Free plan.
2. Create the D1 database and deploy the Worker using the linked guide.
3. Add Google OAuth Web client ID and secret as Cloudflare Worker secrets.
4. Change Google's authorized redirect URI to the exact Worker callback URL.
5. Point `GMAIL_API` in `src/native.js` to the deployed Worker origin and build a new APK.

**Do not run `firebase deploy --only functions` for Gmail.** The old `functions/` implementation is retained in the repository for reference but is not the active Gmail backend. Do not configure Firebase Functions secrets or enable Blaze for this integration.

## Free-tier notes

Cloudflare Free has published request, CPU, Cron and D1 quotas; Gmail API quotas also apply. The first Worker implementation processes one connected mailbox per scheduled tick and scans 10 messages per run. Only allowlisted bank sender domains are imported; non-bank sender emails are filtered out. Large inboxes can take time. See Cloudflare's current [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) and [D1 pricing/limits](https://developers.cloudflare.com/workers/platform/pricing/). Gmail OAuth apps in Testing may have refresh tokens expire after seven days; public distribution may require Google verification for Gmail restricted scopes.
