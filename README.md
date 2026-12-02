# Gemstone Code

Gemstone Code is a React single-page application served by Vite.

## Get started

Install dependencies:

```bash
npm install
```

Start the Vite development server:

```bash
npm run dev
```

Create a production build:

```bash
npm run build
```

The browser entry point is `src/main.jsx`.

## Web push notifications

To enable purchase notifications, set `VITE_FIREBASE_VAPID_KEY` in `.env.local` to the Web Push certificate key from Firebase Console under Project settings > Cloud Messaging. Users must allow browser notifications; purchases continue normally if push is unavailable or permission is declined.

## Customer service ticket emails

Ticket submissions are stored in Firestore and emailed to `gems021072@gmail.com` by a Cloud Function. Configure a Gmail App Password for that account as a Secret Manager secret before deploying the ticket functions:

```bash
firebase functions:secrets:set CUSTOMER_SERVICE_GMAIL_APP_PASSWORD
firebase deploy --only functions:submitCustomerServiceTicket,functions:emailCustomerServiceTicket
```

The Gmail account must have 2-Step Verification enabled to create an App Password. Do not put the password in source code or commit it to the repository.
