# ORGANIGO location and web push

Local implementation on main. Keep all dispatch flags off until a separate release approval. Never use a production recipient list for testing.

## Isolated preview

Run node backend/scripts/local-preview.cjs from the repository root with the backend development dependencies and MongoDB binary installed. In a second terminal run npm run dev -- --mode isolated --port 5187 --strictPort. Open http://127.0.0.1:5187/. This starts a disposable local test database with two products, a 10 km Chaibasa radius and push disabled. Data does not persist between sessions.

## Setup for a separate test environment

1. In Firebase Console, create or choose a testing project. Under Project settings → General → Your apps, register a Web app. Copy the public SDK fields into local Vite configuration. Under Project settings → Cloud Messaging → Web Push certificates, generate a key pair. Copy only the public VAPID key. Verify Firebase Cloud Messaging API (HTTP v1) and FCM Registration API are enabled in that project.
2. Set these frontend values in an ignored local environment file or the frontend environment manager. Restart Vite after changes. Only public client settings go here.

~~~dotenv
VITE_FIREBASE_API_KEY=<apiKey>
VITE_FIREBASE_PROJECT_ID=<projectId>
VITE_FIREBASE_APP_ID=<appId>
VITE_FIREBASE_MESSAGING_SENDER_ID=<messagingSenderId>
VITE_FIREBASE_VAPID_KEY=<public web push key>
VITE_PUSH_GUESTS_ENABLED=false
~~~

3. In the backend secret manager, use a dedicated service identity with FCM send access for this project. Mount its JSON outside the repository and point GOOGLE_APPLICATION_CREDENTIALS to that file. Alternatively set FIREBASE_SERVICE_ACCOUNT_JSON to the full service account JSON using the secret manager. Use one method. Never paste the private key into chat, Git, screenshots or Vite. Generate PUSH_TOKEN_KEY once in a private terminal with node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))". Back it up securely. Changing the key without re-encrypting existing token records invalidates them.

~~~dotenv
FIREBASE_PROJECT_ID=<same projectId>
GOOGLE_APPLICATION_CREDENTIALS=<absolute private mounted JSON path>
PUSH_TOKEN_KEY=<64 hex characters>
PUSH_ENABLED=false
PUSH_CAMPAIGNS_ENABLED=false
PUSH_GUESTS_ENABLED=false
~~~

4. Use a dedicated test MongoDB and existing authentication and origin settings. Install with npm ci and npm --prefix backend ci. Verify unique indexes for PushDevice, PushPreference, PushAttempt and PushCampaign before enabling. Run npm --prefix backend run dev and npm run dev. Default development uses HTTPS and proxies the local backend on port 5000. Use a trusted secure origin or loopback. The customer-otp demo mode normally proxies Render, so avoid that default for isolated API tests.
5. Only in isolation, enable PUSH_ENABLED and restart backend. Check GET /api/notifications/push/availability. This confirms initialization only. Sign in as a test customer, select an address, enable push, inspect Account settings and run a test order. Confirm foreground, background and closed-tab notifications and click destinations. The network must permit Firebase registration and FCM send requests. On iOS/iPadOS 16.4+ use Safari → Share → Add to Home Screen and open the installed web app. OS, browser and user settings can suppress delivery.
6. Keep PUSH_CAMPAIGNS_ENABLED off during development. The admin test button only displays a local browser test. For a future approved campaign, Super Admin grants SEND_PUSH explicitly to an Operations employee assigned to an OWN branch. Open /store-admin/notifications. Super Admin can select a city, branch or global scope at /super-admin/notifications. Guest opt-in requires both guest flags, permits only global new arrivals and ends on login. Offers, menu alerts, product announcements and subscription reminders are separate opt-ins. Review campaign text manually for personal details. Use only same-site /categories/ images.
7. To stop all dispatch set PUSH_ENABLED=false and restart every backend instance. Review scheduled campaigns before re-enabling. Cancel pending campaigns from the centre. No database reset is needed.

## Delivery semantics and limits

- Existing Ola-backed address lookup, saved addresses, nearby results and delivery checks remain authoritative. No Google provider was configured. A GPS reading over 200 m accuracy radius requires manual selection or retry. The modal asks once per browser storage profile.
- A single service worker receives FCM data messages, checks the active device binding and displays system notifications with or without a visible tab. Only a random binding marker is cached. Never cache API or checkout responses. Logout clears local consent and attempts unbinding with a retry on a later shop visit. Devices refresh on a return or focus after 24 hours and expire after 90 days.
- Run an always-on backend. Each minute it reads majority-committed order history with a one-minute overlap and one-hour restart lookback. Unique per-device event claims favor avoiding duplicates. A crash after claiming or transient provider failure can lose a notification. No automatic resend or guaranteed delivery. Monitor failed and interrupted attempts. Accepted means FCM accepted a request.
- The current order workflow has no separate Preparing transition. Existing subscriptions allow drafts only and reject scheduling. Reminder readers support ACTIVE plans with a real nextDeliveryAt or endDate once available. No invented activity or renewal charges.
- Branch and city segments use delivered-order store membership or active subscriptions. Department segments use explicitly mapped categories only. Auto-only products and unmapped legacy orders may be omitted. Canteen uses own Kitchen purchases, restaurant uses partner Kitchen purchases and grocery uses partner Mart purchases. Own-branch staff cannot reach a partner branch. Global eligible includes consenting devices, with guests limited as above. Recheck these segments against staging data before launch.
- Validate denied location, unavailable GPS, timeout, saved and changed addresses, outside-radius browsing and blocked checkout. Use isolated accounts for Android Chrome, desktop Chrome/Edge, iOS Home Screen, multiple devices, logout/relogin, opt-out, failed sends, timezone scheduling, cancellation and revoked admin permissions. No actual promotional send is needed. Run node --test backend/tests/webPush.test.js for mocked checks.

## Changed files

- backend/scripts/local-preview.cjs
- vite.config.js

- backend/config/organizationPermissions.js
- backend/models/Order.js
- backend/models/OrganizationMember.js
- backend/models/WebPush.js
- backend/package-lock.json
- backend/package.json
- backend/routes/webPush.js
- backend/server.js
- backend/tests/webPush.test.js
- backend/utils/pushPolicy.js
- backend/utils/pushWorker.js
- index.html
- docs/project/MASTER_ROADMAP.md
- package-lock.json
- package.json
- public/og-192.png
- public/og-512.png
- public/organigo-push.js
- public/organigo.webmanifest
- src/admin/pages/Admin.jsx
- src/admin/pages/PushCentre.jsx
- src/admin/routes.mjs
- src/admin/utils/employeePermissions.mjs
- src/admin/utils/operationsMenu.mjs
- src/components/Header.jsx
- src/components/Header/getAccurateLocation.js
- src/components/notifications/PermissionGate.jsx
- src/components/notifications/permissions.css
- src/components/notifications/PushSettings.jsx
- src/layouts/CustomerLayout.jsx
- src/pages/Account.jsx
- src/services/webPush.js
- src/utils/auth.js
- src/utils/pushDisconnect.js
- vercel.json
- docs/notifications/WEB_PUSH.md

## Customer account simplification (local follow-up)

The main customer account and header no longer expose an inbox or technical notification settings. Account & Privacy has one explicit promotional preference, with legacy per-topic preferences preserved until the customer changes it. The new promotional endpoint only changes offers, products and canteen flags. Device alerts can be enabled or turned off separately from marketing consent. The notification offer is non-modal and does not request device permission until clicked.

The existing Firebase provider, worker, admin campaigns and in-app notification storage for internal/admin use remain intact. An explicitly consenting customer can reconnect their own previously enabled browser after login if browser permission remains granted; a different account does not inherit that opt-in. Delivery attempts use one bounded retry for explicit temporary FCM errors, with a fresh binding, consent and campaign authority check; this is not a durable queue or a guarantee of delivery. Guest alerts do not receive retries. Subscription activation is still unavailable, so no synthetic subscription events are dispatched.

Verify actual Android, desktop and installed iOS PWA delivery with a separately configured test Firebase project. This release does not set credentials, enable campaign flags or send notifications.
