# ORGANIGO project context

Internal name stays ORGANIGO. Customer identity must be configurable. Serve Fresh produce and preparation, Food kitchens and subscriptions, Market owned and partner grocery stores across cities. Preserve one customer checkout with store-specific fulfillment, delivery and accounting.

React + Vite in src. Customer routes live in App.jsx, dashboard paths in admin/routes.mjs. Rider portal is web. Express in backend/server.js mounts 19 baseline route files with 23 Mongoose models. Auth uses bearer sessions, bcrypt, admin TOTP and tester invitations. Branch, Organization and StoreMembership govern scope. Product, Inventory and StorePrice feed config/commerce.js and config/marketplace.js. Checkout must revalidate prices and stock. See backend/COMMERCE.md and PAYMENTS.md. Cloudinary handles images.

Vite dev proxies /api to localhost port 5000. Built site defaults to organigo-backend-testing.onrender.com unless VITE_API_BASE_URL overrides it. Testing host organigo-testing.vercel.app. Production needs explicit independent configuration. Never copy credentials, private customer data or OTPs here.

Block 3 | base 691ebbd | Rider input truncated +91 paste. Added normalization and approval guidance. Pending profiles intentionally inactive. Catalog now refreshes on location event. Reject mismatched branch price sources. Build and 13 web tests passed. API baseline plus new isolation regression passed. Live reports unresolved without affected scoped records. Check COMMERCE_BRANCH_ID, delivery active, published approved organization, coordinates, matching stock and price, rider status and role.
