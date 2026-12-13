# XCard Gmail automatic transaction sync

This branch adds a server-side, Gmail read-only integration. The user approves Gmail once. The backend imports historical mail in pages and polls Gmail every 15 minutes for new eligible transaction emails. It continues while the Android app is closed.

## Google Cloud setup

1. In Google Cloud Console, select Firebase project `xpord-8a5e5` and enable the **Gmail API**.
2. Configure the OAuth consent screen and add your account as a test user while testing.
3. Create an OAuth **Web application** client (not an Android client). Add this exact authorized redirect URI:

   `https://us-central1-xpord-8a5e5.cloudfunctions.net/gmailOAuthCallback`

4. Copy the Web client ID and client secret. The requested scope is read-only: `https://www.googleapis.com/auth/gmail.readonly`.
5. Install Firebase CLI, sign in, and select the project:

   ```sh
   npm install -g firebase-tools
   firebase login
   firebase use xpord-8a5e5
   ```

6. Set backend secrets. Generate independent random secrets; never commit them:

   ```sh
   firebase functions:secrets:set GMAIL_CLIENT_ID
   firebase functions:secrets:set GMAIL_CLIENT_SECRET
   firebase functions:secrets:set GMAIL_STATE_SECRET
   openssl rand -base64 32
   firebase functions:secrets:set GMAIL_TOKEN_ENCRYPTION_KEY
   ```

   Enter the Web OAuth client ID, client secret, a long random state-signing secret, and the base64 OpenSSL output respectively. The encryption key must decode to exactly 32 bytes.

7. Deploy Cloud Functions and Firestore rules:

   ```sh
   firebase deploy --only functions,firestore:rules --project xpord-8a5e5
   ```

   Scheduled functions require the Firebase/Google Cloud Blaze billing plan and Cloud Scheduler permissions.

## Android build

Run `./setup.sh`. It installs `@capacitor/browser`, builds the web app, syncs Capacitor, and adds the `xcard://gmail-connected` deep link to the generated Android MainActivity. Build the APK through the existing GitHub Actions workflow or Android Gradle build.

## Sync behavior

- The first connection scans all mail with Gmail query `in:anywhere after:1970/01/01`, paginated at 500 message IDs per run.
- The starting Gmail history cursor is retained during the full scan so new messages arriving during initial import are not skipped.
- Cloud Scheduler checks for new messages every 15 minutes, even when XCard is closed.
- Raw email bodies are not stored. Only parsed transaction records are stored, encrypted with AES-256-GCM in a server-only Firestore collection.
- The app fetches new records through an authenticated HTTPS endpoint and saves them into its existing passphrase-encrypted transaction ledger. Existing transaction deletion markers and encryption remain intact.
- Gmail read access tokens are never stored on the device. Refresh tokens are encrypted server-side. Disconnect revokes the token and stops scheduled sync.

## Google OAuth testing note

For an External OAuth consent screen left in **Testing**, Google may expire refresh tokens after 7 days. To keep automatic sync running continuously, publish/configure the consent screen appropriately and complete any Google verification required for the Gmail restricted scope. Public distribution of Gmail read access can require Google verification and a security assessment. Until Google OAuth setup and backend deployment are complete, Gmail connection cannot work in the APK.

## Privacy

XCard requests Gmail read-only access. It does not send, modify, or delete mail. Transaction candidates are marked `detected` and should be checked before confirmation. Never commit OAuth client secrets or token-encryption keys.
