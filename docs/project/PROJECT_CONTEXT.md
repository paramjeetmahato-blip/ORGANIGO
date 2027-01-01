# ORGANIGO project context

## 2026-12-19 | Storefront design

Guest desktop entry uses a branded photo layout. Mobile opens shopping directly. DepartmentPhoto uses Unsplash with local service fallbacks.


## Current checkpoint - 18 December 2026

Development branch development/day1-mvp-20261218. Day 2 follows GitHub 0588637. Use git log -1 for the tip. No merge or deployment.
Day 2 implemented URL modes, location refresh, desktop editorial hero, mobile direct shopping, responsive catalog, available partner filtering and branded footer. Mobile test navigation now requires explicit VITE_SHOW_TEST_BOTTOM_NAV=true.
Build and lint passed. 16 web and 83 backend tests passed, four replica tests skipped. Browser sizes 1366x768, 390x844 and 360x800 had no horizontal document overflow. Chaibasa location, category, details, back, guest cart and login redirect checked before cleanup. Search empty/reset and no stock checked afterward. No order placed.
Owner exception for one testing Apple only. Its matching price and inventory were removed and verified. Atlas products became empty independently before final product removal. No further deletion authorized.
Next Day 3 - verify populated multi-card grids and store filters in isolated fixtures, category links, search and location history, custom cutting availability, image quality, keyboard and touch, and authenticated checkout. No live changes.
Release blockers - reproduce store visibility and rider reports against scoped fixtures, run four replica tests, verify brand uploads and rollback, finish legacy brand coverage, restrict CORS and resolve dependency findings. Production runtime blocks developer OTP even for testing hosting. Verify real OTP delivery before rollout.

Internal name stays ORGANIGO. Customer identity must be configurable. Serve Fresh produce and preparation, Food kitchens and subscriptions, Market owned and partner grocery stores across cities. Preserve one customer checkout with store-specific fulfillment, delivery and accounting.

React + Vite in src. Customer routes live in App.jsx, dashboard paths in admin/routes.mjs. Rider portal is web. Express in backend/server.js mounts 19 baseline route files with 23 Mongoose models. Auth uses bearer sessions, bcrypt, admin TOTP and tester invitations. Branch, Organization and StoreMembership govern scope. Product, Inventory and StorePrice feed config/commerce.js and config/marketplace.js. Checkout must revalidate prices and stock. See docs/commerce/COMMERCE.md and docs/payments/PAYMENTS.md. Cloudinary handles images.

Vite dev proxies /api to localhost port 5000. Built site defaults to organigo-backend-testing.onrender.com unless VITE_API_BASE_URL overrides it. Testing host organigo-testing.vercel.app. Production needs explicit independent configuration. Never copy credentials, private customer data or OTPs here.

Block 3 | base 691ebbd | Rider input truncated +91 paste. Added normalization and approval guidance. Pending profiles intentionally inactive. Catalog now refreshes on location event. Reject mismatched branch price sources. Build and 13 web tests passed. API baseline plus new isolation regression passed. Live reports unresolved without affected scoped records. Check COMMERCE_BRANCH_ID, delivery active, published approved organization, coordinates, matching stock and price, rider status and role.

Block 4 | base 48ae3ce | Append-only BrandRevision with actor and restore metadata. GET /api/branding public. History and PUT use Super Admin. Existing Cloudinary endpoint, customer context and /super-admin/branding editor wired. Build and source lint clean, 13 web and 82 API tests pass, 4 skipped. Mocked persistence. Real upload, database and visual acceptance pending.

Desktop landing | base 90c2d95 | 1366x768 desktop guest landing loaded with 1400px photo. 390x844 opened shopping directly. Build passed, web 14 and backend 82 passed, four skipped.

OTP isolation and local Vite | base 4cd0762 | Landing commit 4cd0762. Restrict developer OTP and invited sessions to explicit test or development runtime with organigo_testing and OTP_DEV_MODE enabled. Production disables them even on testing DB. Vite loopback only. Build and lint clean, 14 web and 83 backend pass, 4 skipped. CORS and dependency remediation open.


## 19 December | paused at owner request

Local consolidation/dec19 from GitHub cff1259. Backups checkpoint-dec19.bundle and desktop-dec19.bundle verified. Keep main 6914978 unchanged until approval. Both Git providers trigger deployments (Vercel also previews). No push or deployment. After approval and safe consolidation use main. For every block audit, checkpoint, develop, clean references, secure, test, update seven logs, verify locally and deploy only with approval.
Store permissions and multi-store already included. Adapted corporate navigation and safe section lookup, consolidated repeated brand card. No tracked files deleted. Reject obsolete release auth and retain backups. Added exact browser origin checks. Set CORS_ORIGINS for approved HTTPS clients before rollout. Verify SMS and testing configuration. Never enable developer OTP in production.
Clean sandbox build, lint, 16 web and 86 API passed, plus one new corporate render test separately. Both dependency audits zero after lock updates and minimatch compatibility override. Four replica tests skipped. Download stopped to conserve usage. Next resume disposable replica checks, final lint including new test and owner approval. No business data changes.

## Testing release | 19 December 2026

Owner approved first main consolidation and local, Vercel and Render testing release. Use main going forward. Previous GitHub main 6914978, development cff1259, local checkpoint 947c641. Keep backups. No business data changes. Reuse previous checks including the new corporate test and its completed lint. The isolated replica run is separate. Redact unexpected errors on hosted testing and configure the exact testing website origin. Test OTP remains restricted to opted-in nonproduction testing DB. Do not launch production.
Next verify releases by commit and continue Day 3. Check git log -1 for current revision.


## 2026-12-19 | Testing URL update

/shop, /fresh, /food and /market use the same Home component. Root query links remain supported.


## 2026-12-19 | Customer and operations integration

Desktop guest welcome and direct mobile shopping share Fresh, Food and Market navigation. CustomerTheme.css scopes forms, cards and accessible focus. NotificationCentre uses authenticated requests. Pickup requires acceptance.

## 2026-12-19 Customer care and cart

/account/support offers automated answers and a private thread. /super-admin/support polls the inbox. Messages refresh every 15 seconds in visible tabs.

## 2026-12-19 Login and cart

Login reuses DepartmentPhoto, brand tagline and logo. Support replaces the city footer.

## 2026-12-19 Department photography

Photo references on Unsplash by placement.

- login https://unsplash.com/photos/harvest-basket-with-tomatoes-and-vegetables-hmoDcZnB7uw https://unsplash.com/photos/indian-thalis-with-rice-and-a-variety-of-dishes-adzbTddUg68 https://unsplash.com/photos/a-table-topped-with-bowls-filled-with-different-colored-spices-N7pbWwvFudw
- landing https://unsplash.com/photos/basket-of-fresh-vegetables-in-a-wooden-cart-A_TL6HVZTyY https://unsplash.com/photos/indian-thali-with-dal-and-rice-wl8CclyVOVY https://unsplash.com/photos/a-variety-of-spices-on-display-in-bowls-nhC6EpmDkgY
- shop https://unsplash.com/photos/green-and-red-vegetable-on-brown-woven-basket-vO1h-ZUlSKM https://unsplash.com/photos/south-indian-thali-meal-with-curry-A1Jlbgd9cdg https://unsplash.com/photos/spices-and-grains-displayed-at-a-market-with-price-tags-VfG92IONHgc
- cards https://unsplash.com/photos/a-basket-of-vegetables-woJMyVXl0kU https://unsplash.com/photos/indian-thali-meal-with-curry-9iDRF3gVngk https://unsplash.com/photos/spices-and-flour-mixed-in-a-white-bowl-JZpzDAVNzaE

Brand copy review at 2ee924f. Replaced two hardcoded delivery slogans with labels. Keep existing configurable branding pending original copy approval.

## 2026-12-19 Tagline

Central default tagline now reads Picked Fresh. Made Yours.

## Account layout refresh

Phone actions stack. Desktop separates the sidebar from content. Cart retry moves below account content.

## Customer OTP

Demo requires an isolated testing database, non-production runtime and opt-in. Use the demo customer action.

## Account and cart navigation

Shared HeaderCart uses a fixed 44px control. Mobile shop retains the floating cart.

## Shared desktop header and storefront photography

Desktop account search submits to Shop via router state. Compact account header through 680px.

## Editorial photography and About

Five optional Cloudinary photo fields use existing brand revisions. Empty fields select editorial defaults.

## Compact login

Single-column phone entry with optional brand photo. OTP steps omit the photo.

## Storefront login dialog

Native dialog over shop at 840px and above. Compact screens retain one full-page login. Shop origin travels in route state.

## Phone field focus

Login phone wrapper owns focus styling.

## Staff sign-in pages

WorkspaceLogin selects role artwork by path. Customer sign-in stays separate.

## Account header and orders

Expandable order summaries with product thumbnails. Desktop shopping header preserved.

## Mobile cart and profile

Through 680px the shop shows a floating cart with items. Product detail returns to shop. Desktop keeps its cart.

## Delivery location

Optional VITE_GOOGLE_MAPS_API_KEY selects Google Maps JavaScript, Places API (New) and Geocoding API. Configure VITE_GOOGLE_MAP_ID for a custom map. No key retains Leaflet and existing search.

## Shared map access

MapAccess uses Google Maps URLs without credentials and on-demand embedded previews when configured.

## Master catalogue and inventory (2026-12-21)

Super Admin reviews /super-admin/catalog. Store requests hold inactive master records with branch-specific inventory and rates. Existing listings retain their ownership.

## Fresh packs (2026-12-21)

StorePrice holds options with unique IDs. Cart uses these IDs. Orders retain parent, net and raw grams, preparation time and cutting fee. Estimated trim uses yield rounded up to whole raw grams.

## Responsive catalogue review (2026-12-21)

Department filters use category names and shared shopping rules. Existing database categories remain authoritative.

### Customer preview (21 Dec 2026)

First guest root visit now shows the landing page on mobile and desktop. Repeat visits open shopping. Direct shop and product links stay accessible. Reviewed 17 isolated listings across 12 categories, including two gram-based products. Test charges are local only.

## Department rollout - 2026-12-21

Fresh covers produce and cutting, Kitchen covers meals, salads and juices, Mart covers groceries. Canonical links /fresh, /kitchen, /mart. Legacy /food and /market URLs and brand photo keys still resolve. Shared basket and checkout. Only the homepage uses device-specific display settings.
