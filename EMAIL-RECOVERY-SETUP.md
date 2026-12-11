# XCard email-only vault recovery (backend setup)

This feature is not active until the Firebase Functions and Hosting setup below is deployed.

## Security model
- The vault remains encrypted on the client with AES-GCM.
- To support email-only recovery from any device, the backend keeps a server-encrypted copy of the random vault key. The key is encrypted with an AES-256-GCM secret held in Firebase Secret Manager; it is never stored as plaintext in Firestore.
- A verified account email receives a random one-time reset link. Tokens are stored only as SHA-256 hashes, expire after 15 minutes, are single-use, and requests are rate-limited.
- **Email account compromise or compromise of the recovery backend can allow vault recovery.** This is the security trade-off explicitly selected for email-only recovery.

## Required setup
1. Enable Firebase App Check for the Android app and configure its Play Integrity provider.
2. Upgrade the Firebase project to the Blaze plan; Cloud Functions deployment requires billing.
3. Configure Firebase Hosting for the app URL and deploy Hosting.
4. Generate a 32-byte random secret (64 hex characters) for `XCARD_ESCROW_SECRET`. Store it only with Firebase Secret Manager.
5. Configure SMTP secrets: `XCARD_SMTP_HOST`, `XCARD_SMTP_PORT`, `XCARD_SMTP_USER`, `XCARD_SMTP_PASS`, `XCARD_MAIL_FROM`.
6. Set `XCARD_APP_URL` to the deployed HTTPS Hosting URL.
7. Deploy: `firebase deploy --only functions,firestore:rules,hosting`.

Do not commit secrets or put them in the Android app. Do not test against real user data until the backend is deployed and the recovery migration is verified.

## Existing vaults
Existing users must successfully unlock once while online so the client can register the vault key escrow. If the escrow registration has not completed, email reset is not available for that vault yet. Existing card and bank payloads are not rewritten by the recovery operation.
