# Firebase Setup Guide — Red Book GST ERP

This guide explains how to connect your production Firebase project so all company records, invoices, GST reports, documents, and audit logs persist securely in the cloud across all devices.

## 1. Create a Firebase Project
1. Go to the [Firebase Console](https://console.firebase.google.com/).
2. Click **Add Project** and name it (e.g., `red-book-gst-erp`).
3. Enable or skip Google Analytics as preferred.

## 2. Enable Authentication (Google Sign-In)
1. In the left sidebar, go to **Build → Authentication → Get started**.
2. Open the **Sign-in method** tab.
3. Enable **Google** provider, set your project support email, and save.
4. Under **Settings → Authorized domains**, add your production domain (e.g., `your-app.web.app` or custom domain; `localhost` is authorized by default).

## 3. Enable Cloud Firestore & Firebase Storage
1. Go to **Build → Firestore Database → Create database**.
2. Choose **Production mode** and select the `asia-south1 (Mumbai)` region for lowest latency in India.
3. Go to **Build → Storage → Get started** and choose the same region.

## 4. Deploy Security Rules & Composite Indexes
Using the Firebase CLI (`npm i -g firebase-tools`):
```bash
firebase login
firebase use --add   # select your project
firebase deploy --only firestore:rules,firestore:indexes,storage
```

## 5. Configure Environment Variables
1. In Firebase Console → **Project Settings (gear icon) → General → Your apps**, click the **Web (`</>`)** icon to register a web app.
2. Copy the `firebaseConfig` values.
3. Copy `.env.local.example` to `.env.local` in the project root and paste your values:
```env
NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=...
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
NEXT_PUBLIC_FIREBASE_APP_ID=...
```
4. Never commit `.env.local` or any Firebase Admin / Service Account JSON keys to Git or frontend code.

## 6. Automated Firestore Backups (Recommended for Production)
In Google Cloud Console (linked to your Firebase project):
1. Navigate to **Firestore → Backups** (or Cloud Scheduler + `gcloud firestore export`).
2. Configure a daily scheduled backup to a Cloud Storage bucket with a 30–90 day retention policy.
3. You can also download an instant full JSON backup anytime from **Settings → Data Safety & Backups** inside the ERP.
