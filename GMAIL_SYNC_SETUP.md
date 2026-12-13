# XCard Gmail automatic transaction sync

This branch adds a server-side Gmail read-only integration. Gmail access is granted once by the user; the backend imports historical mail in paginated batches and polls Gmail every 15 minutes for new eligible transaction emails. It continues while the Android app is closed.

## Google Cloud setup

1. In Google Cloud Console, select Firebase project `xpord-8a5e5` and enable the **Gmail API**.
2. Configure the OAuth consent screen. Add your account as a test user while testing.
3. Create an OAuth **Web application** client (not an Android client). Add this exact authorized redirect URI:

   `https://us-central1-xpord-8a5e5.cloudfunctions.net/gmailOAuthCallback`

4. Copy the Web client ID and client secret. The requested scope is read-only: `https://www.googleapis.com/auth/gmail.readonly`.
5. Install Firebase CLI, sign in, and select the project:

   ```sh
   npm install -g firebase-tools
   firebase login
   firebase use xpord-8a5e5
   ```

6. Set the backend secrets. Generate independent random secrets; do not commit them:

   ```sh
   firebase functions:secrets:set GMAIL_CLIENT_ID
   firebase functions:secrets:set GMAIL_CLIENT_SECRET
   firebase functions:secrets:set GMAIL_STATE_SECRET
   openssl rand -base64 32
   firebase functions:secrets:set GMAIL_TOKEN_ENCRYPTION_KEY
   ```

   Paste the Web OAuth client ID, client secret, a long random state-signing secret, and the base64 output from OpenSSL respectively. The encryption key must decode to exactly 32 bytes.

7. Deploy functions and Firestore rules:

   ```sh
   firebase deploy --only functions,firestore:rules --project xpord-8a5e5
   ```

   Scheduled functions require the Firebase/Google Cloud Blaze billing plan and Cloud Scheduler permissions.

## Android build

Run `./setup.sh`. It installs `@capacitor/browser`, builds the web app, syncs Capacitor, and adds the `xcard://gmail-connected` deep link to the generated Android MainActivity. Build the APK using the existing GitHub Actions workflow or Android Gradle build.

## How sync works

- The first connection scans all mail using Gmail query `in:anywhere after:1970/01/01`, with pagination (500 message IDs per scheduled run).
- It stores the starting Gmail history cursor before the initial scan; once the historical scan finishes, it processes mail added during that scan before advancing the cursor.
- A scheduled Cloud Function checks for new messages every 15 minutes, even when XCard is closed.
- Eligible transaction records are stored separately in `users/{uid}/gmailTransactions` and merged into the app ledger on next app launch/sync. Gmail refresh tokens are encrypted with AES-256-GCM and stored in the server-only top-level `gmailConnections` collection; clients have no Firestore rule granting access to that collection.
- Gmail email content is parsed for transaction fields only; the raw email body is not saved. Detected records remain in `detected` state for user verification.
- The Profile screen shows connection and initial-history status. Disconnect removes the stored refresh token and attempts to revoke it with Google.

## Important Google OAuth testing note

For an External OAuth consent screen left in **Testing**, Google may expire refresh tokens after 7 days. To keep automatic sync running continuously, publish/configure the consent screen appropriately and complete any Google verification required for the Gmail restricted scope. Public distribution of Gmail read access can require Google verification and a security assessment. Until Google approval and backend deployment are complete, Gmail connection cannot work in the APK.

## Privacy and safety

Gmail scope is read-only. XCard does not send, modify, or delete mail. Transaction emails are only classified when the parser finds a plausible amount and an unambiguous incoming/outgoing direction. All imported transactions are marked `detected` and should be checked before confirmation. Never commit OAuth client secrets or token-encryption keys.
