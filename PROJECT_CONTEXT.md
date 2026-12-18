# ORGANIGO project context

## Current checkpoint - 18 December 2026

Development branch development/day1-mvp-20261218. Day 2 follows GitHub 0588637. Use git log -1 for the tip. No merge or deployment.
Day 2 implemented URL modes, location refresh, desktop editorial hero, mobile direct shopping, responsive catalog, available partner filtering and branded footer. Mobile test navigation now requires explicit VITE_SHOW_TEST_BOTTOM_NAV=true.
Build and lint passed. 16 web and 83 backend tests passed, four replica tests skipped. Browser sizes 1366x768, 390x844 and 360x800 had no horizontal document overflow. Chaibasa location, category, details, back, guest cart and login redirect checked before cleanup. Search empty/reset and no stock checked afterward. No order placed.
Owner exception for one testing Apple only. Its matching price and inventory were removed and verified. Atlas products became empty independently before final product removal. No further deletion authorized.
Next Day 3 - verify populated multi-card grids and store filters in isolated fixtures, category links, search and location history, custom cutting availability, image quality, keyboard and touch, and authenticated checkout. No live changes.
Release blockers - reproduce store visibility and rider reports against scoped fixtures, run four replica tests, verify brand uploads and rollback, finish legacy brand coverage, restrict CORS and resolve dependency findings. Production runtime blocks developer OTP even for testing hosting. Verify real OTP delivery before rollout.

Internal name stays ORGANIGO. Customer identity must be configurable. Serve Fresh produce and preparation, Food kitchens and subscriptions, Market owned and partner grocery stores across cities. Preserve one customer checkout with store-specific fulfillment, delivery and accounting.

React + Vite in src. Customer routes live in App.jsx, dashboard paths in admin/routes.mjs. Rider portal is web. Express in backend/server.js mounts 19 baseline route files with 23 Mongoose models. Auth uses bearer sessions, bcrypt, admin TOTP and tester invitations. Branch, Organization and StoreMembership govern scope. Product, Inventory and StorePrice feed config/commerce.js and config/marketplace.js. Checkout must revalidate prices and stock. See backend/COMMERCE.md and PAYMENTS.md. Cloudinary handles images.

Vite dev proxies /api to localhost port 5000. Built site defaults to organigo-backend-testing.onrender.com unless VITE_API_BASE_URL overrides it. Testing host organigo-testing.vercel.app. Production needs explicit independent configuration. Never copy credentials, private customer data or OTPs here.

Block 3 | base 691ebbd | Rider input truncated +91 paste. Added normalization and approval guidance. Pending profiles intentionally inactive. Catalog now refreshes on location event. Reject mismatched branch price sources. Build and 13 web tests passed. API baseline plus new isolation regression passed. Live reports unresolved without affected scoped records. Check COMMERCE_BRANCH_ID, delivery active, published approved organization, coordinates, matching stock and price, rider status and role.

Block 4 | base 48ae3ce | Append-only BrandRevision with actor and restore metadata. GET /api/branding public. History and PUT use Super Admin. Existing Cloudinary endpoint, customer context and /super-admin/branding editor wired. Build and source lint clean, 13 web and 82 API tests pass, 4 skipped. Mocked persistence. Real upload, database and visual acceptance pending.

Desktop landing | base 90c2d95 | 1366x768 desktop guest landing loaded with 1400px photo. 390x844 opened shopping directly. Build passed, web 14 and backend 82 passed, four skipped.

OTP isolation and local Vite | base 4cd0762 | Landing commit 4cd0762. Restrict developer OTP and invited sessions to explicit test or development runtime with organigo_testing and OTP_DEV_MODE enabled. Production disables them even on testing DB. Vite loopback only. Build and lint clean, 14 web and 83 backend pass, 4 skipped. CORS and dependency remediation open.
