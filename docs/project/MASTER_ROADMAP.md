# ORGANIGO | 30-day MVP plan

## 2026-12-28 | Isolated preview

Local replica test run passed 94/94 including subscription and rollback checks. Two test products returned both inside and outside the area. Chaibasa quote accepted and outside quote rejected. Port 5000 still disconnected from MongoDB. No Atlas or Firebase changes.

## 2026-12-28 | Location and web push · local main

- [x] Phase 1. Explicit GPS or manual picker and browse option. Desktop and mobile layout checked. Existing delivery rules retained.
- [x] Phase 2. Web SDK, Admin SDK, consent, device binding, manifest and worker implemented behind configuration.
- [x] Phase 3. Committed order history reader and reminder hooks. Preparing and active plans depend on future workflow support.
- [x] Phase 4. Scoped Notification Centre, local test, preview, reports and campaign checks.
- [x] Phase 5. Scheduling, cancellation and customer topic preferences.
- [ ] Phase 6. Selected tests 214 pass, 1 skipped without COMMERCE_TEST_URI. Build and targeted lint passed. Pending isolated Firebase, DB, real devices, delivery radius, authenticated admin and checkout verification. See docs/notifications/WEB_PUSH.md.
- [ ] Release requires explicit approval. No campaigns sent.

## 2026-12-19 | Storefront design

Desktop welcome and responsive shopping redesign implemented locally. Next verify stocked product cards, search and cart with an eligible testing address.


## Current checkpoint - 18 December 2026

Development branch development/day1-mvp-20261218. Day 2 follows GitHub 0588637. Use git log -1 for the tip. No merge or deployment.
Day 2 implemented URL modes, location refresh, desktop editorial hero, mobile direct shopping, responsive catalog, available partner filtering and branded footer. Mobile test navigation now requires explicit VITE_SHOW_TEST_BOTTOM_NAV=true.
Build and lint passed. 16 web and 83 backend tests passed, four replica tests skipped. Browser sizes 1366x768, 390x844 and 360x800 had no horizontal document overflow. Chaibasa location, category, details, back, guest cart and login redirect checked before cleanup. Search empty/reset and no stock checked afterward. No order placed.
Owner exception for one testing Apple only. Its matching price and inventory were removed and verified. Atlas products became empty independently before final product removal. No further deletion authorized.
Next Day 3 - verify populated multi-card grids and store filters in isolated fixtures, category links, search and location history, custom cutting availability, image quality, keyboard and touch, and authenticated checkout. No live changes.
Release blockers - reproduce store visibility and rider reports against scoped fixtures, run four replica tests, verify brand uploads and rollback, finish legacy brand coverage, restrict CORS and resolve dependency findings. Production runtime blocks developer OTP even for testing hosting. Verify real OTP delivery before rollout.

Day 1 is the audit and foundation sprint. Each later day is a target subject to the release gates. Track evidence in docs/archive/development/PROGRESS.md. Keep mobile, web and operations on one versioned API.

| Day | Deliverable | Acceptance check |
|---|---|---|
1 | Audit, critical triage, central branding and desktop landing | Separate desktop entry and mobile bypass |
2 | Desktop and mobile shopping homepage | Fresh, Food and Market using available stock |
3 | Product cards, categories, search, location and responsive testing | Deep links, real photography, touch and keyboard |
4 | MFA, session lifecycle, OTP, CORS, dependency fixes | Negative production tests |
5 | Branding and media acceptance | Verify real Cloudinary uploads, history and rollback in isolated staging |
6 | Catalog and rider regression lab | Scoped sample stores, location, stock and approval |
7 | Tenant boundaries, central admin and department permissions | Deny cross-store access |
8 | Mode integration and performance | Navigation and availability under slow networks |
9 | Fresh fruit and vegetable cutting | Weight, preparation charge and stock tested |
10 | Salads and juices | Ingredients, variants and availability |
11 | Food kitchen and restaurant partners | Separate menus, hours and approval |
12 | Lunch, school and office tiffins | Service slots, pause and subscriptions |
13 | Market own grocery, franchise and partner inventory | Scoped SKU, price and stock reconciliation |
14 | Multi-store cart and orders | Split fulfillment, fee totals and rollback |
15 | Delivery zones and rider assignment | Coverage, limits and handoff |
16 | Payment gateway sandbox and COD | Signed callbacks and idempotency |
17 | Refunds, commissions and seller settlements | Reconcile cancelled and split orders |
18 | Customer Android foundation | Secure sign-in and session restore |
19 | Customer Android checkout | Address, cart and tracking parity |
20 | Rider Android foundation | Approval and duty checks |
21 | Rider Android delivery | Offline retries, proof and earnings |
22 | Notifications | Consent, order events and deduplication |
23 | Real-time customer support chat | Conversation access and reconnect |
24 | Customer care calls, WhatsApp and complaints | Ticket creation and escalation |
25 | Support employee dashboard | Department scope and audit |
26 | Accessibility, performance and mobile QA | Slow network, keyboard and back navigation |
27 | Security monitoring and dependency review | Redacted alerts and critical risk resolution |
28 | Backup recovery | Restore isolated copy and reconcile totals |
29 | Full staging rehearsal | Role matrix, device tests, payment and rollback |
30 | Go or no-go review | Evidence, owner approval and release checklist |

No launch on unresolved isolation, authentication, data loss or financial correctness risks. No paid purchases, destructive cleanup, main pushes or production deployment without owner direction.


## 19 December | paused at owner request

Local consolidation/dec19 from GitHub cff1259. Backups checkpoint-dec19.bundle and desktop-dec19.bundle verified. Keep main 6914978 unchanged until approval. Both Git providers trigger deployments (Vercel also previews). No push or deployment. After approval and safe consolidation use main. For every block audit, checkpoint, develop, clean references, secure, test, update seven logs, verify locally and deploy only with approval.
Store permissions and multi-store already included. Adapted corporate navigation and safe section lookup, consolidated repeated brand card. No tracked files deleted. Reject obsolete release auth and retain backups. Added exact browser origin checks. Set CORS_ORIGINS for approved HTTPS clients before rollout. Verify SMS and testing configuration. Never enable developer OTP in production.
Clean sandbox build, lint, 16 web and 86 API passed, plus one new corporate render test separately. Both dependency audits zero after lock updates and minimatch compatibility override. Four replica tests skipped. Download stopped to conserve usage. Next resume disposable replica checks, final lint including new test and owner approval. No business data changes.

## Testing release | 19 December 2026

Owner approved first main consolidation and local, Vercel and Render testing release. Use main going forward. Previous GitHub main 6914978, development cff1259, local checkpoint 947c641. Keep backups. No business data changes. Reuse previous checks including the new corporate test and its completed lint. The isolated replica run is separate. Redact unexpected errors on hosted testing and configure the exact testing website origin. Test OTP remains restricted to opted-in nonproduction testing DB. Do not launch production.
Next verify releases by commit and continue Day 3. Check git log -1 for current revision.


## 2026-12-19 | Testing URL update

Clean department URLs added for testing release.


## 2026-12-19 | Customer and operations integration

Shared responsive customer design, admin analytics, notifications and delivery assignment integrated. Next verify authenticated screens and order lifecycle with isolated test accounts. Subscription helpers do not yet constitute recurring billing.

## 2026-12-19 Customer care and cart

Customer support inbox and checkout progress implemented. Next verify signed-in checkout and replies with separate test accounts.

## 2026-12-19 Login and cart

Responsive login and compact mobile cart complete for testing.

## 2026-12-19 Department photography

Separate editorial photography for landing, login and shopping.

Brand copy review at 2ee924f. Replaced two hardcoded delivery slogans with labels. Keep existing configurable branding pending original copy approval.

## 2026-12-19 Tagline

Owner selected Picked Fresh. Made Yours.

## Account layout refresh

Account and delivery address presentation updated.

## Customer OTP

Four-digit customer sign-in and signup codes.

## Account and cart navigation

Account navigation, chat placement and compact cart updated. Next verify authenticated cart sync.

## Shared desktop header and storefront photography

Desktop account shares shop navigation. Updated storefront, landing and sign-in layouts.

## Editorial photography and About

Storefront photos and About shopping guide added.

## Compact login

Compact customer sign-in screen completed.

## Storefront login dialog

Responsive sign-in now uses a shop backdrop and mobile service photography.

## Phone field focus

Phone entry focus polished.

## Staff sign-in pages

Distinct staff sign-in pages added across six routes.

## Account header and orders

Mobile account location and search added.

## Mobile cart and profile

Mobile shopping cart entry consolidated.

## Delivery location

Address editor refreshed. Live Google activation pending.

## Shared map access

Shared map access across customer, rider and operations pages.

## Master catalogue and inventory (2026-12-21)

Single-pack approval and location-based shelves implemented. Pending linked raw stock, preparation variants, expiry, bulk imports, recipes, subscriptions, reports and homepage controls.

## Fresh packs (2026-12-21)

Whole, peeled, sliced, diced, chopped and grated packs now share store gram stock. Future work includes actual waste records, expiry and recipes.

## Responsive catalogue review (2026-12-21)

Responsive category and catalogue screens ready for local design review. Check real staff accounts before release.

### Customer preview (21 Dec 2026)

First guest root visit now shows the landing page on mobile and desktop. Repeat visits open shopping. Direct shop and product links stay accessible. Reviewed 17 isolated listings across 12 categories, including two gram-based products. Test charges are local only.

## Department rollout - 2026-12-21

Next: store-scoped slab prices and piece/dozen options, GST and HSN inclusive/exclusive rules with invoice tests, packaging, delivery slabs, coupons, redemption limits and margins. Then department reporting and partner/offer filters. Plan Search Console verification, canonical product schema and feed, Merchant Center auto-tagging, consent-aware GTM/GA4 and channel attribution. Never generate srsltid locally. Later: footer/page CMS, media, policy history, order support tickets and operations videos.

### 28 Dec 2026 - Local catalog visibility checkpoint
- Automatic storefront mapping groups salads, juices and peeled produce with Fresh. Explicit department assignments take priority.
- Kitchen includes eligible partner and own listings together. Category links work without a service parameter.
- Local checks passed with 119 tests, 2 database skips, production build and targeted lint.
- Pending live data verification, mixed-seller browser checks and out-of-zone browsing with missing delivery settings. No database migration or deployment.

### 28 Dec 2026 - Media and marketplace review
- Customer landing and department navigation use Harvest, Feast and Mart. Existing routes and stored department identifiers are preserved.
- Media library supports department and asset type, primary photo, framing, replacement and preview. GET /api/product-images/audit returns aggregate review counts for Super Admin.
- GET /api/products/master/report is Super Admin only. Store inventory and kitchen views join outlet rates by organization, branch, product and variant. Variants and legacy review are read-only. Product Approvals opens the existing pending review filter.
- 123 tests passed, 2 MongoDB integration tests skipped. Production build passed. No data migration executed.
- Before migration, capture and restore-test an Atlas backup, compare legacy counts and image links, manually verify proposed categories and reconcile enabled status and branch stock. Do not automatically approve legacy items. Roll back this code with a revert, retaining additive metadata.
- Pending live device checks, media moderation, dish customization and subscription checkout verification.

## 28 Dec 2026 — Marketplace and own canteen

- [x] Phase 1 local homepage. Reuse Home, seller storefronts, product cards and cart. Place own kitchen, Daily preview and partner discovery below department cards. Keep mobile hero hidden.
- [x] Optional GET /api/products/partners?discovery=1 includes listing metadata and services for accepting own kitchens by organization and branch. No migration. Preview has no kitchen services. Category matching is provisional.
- [ ] Phase 1 verification. Test populated listings, location switches, unavailable stock, approvals, seller storefronts, checkout and rider flow with a reachable test backend. Offline checks passed (126), two MongoDB tests skipped. Build passed. Browser showed API errors.
- [ ] Phase 2. Bind menus explicitly to owned kitchen, service, date and fulfillment branch. Scope permissions by organization, region, city, branch and kitchen. Super Admin governs policies. Delegate daily work to city and branch teams, kitchen managers, staff and dispatch. Allow combined roles within assigned scopes. Verify cross-city denials.
- [ ] Phase 3. Publish eligible Daily plans, enrollment, scheduling, pauses, renewals and subscription order generation.
- [ ] Phase 4. Separate partner and franchise ownership, approvals, catalog, preparation, commissions and settlement from own kitchen reporting. Test vendor isolation and reconcile separate ledgers.
- [ ] Phase 5. Verify multi-seller fulfillment, dispatch, rider assignments, cancellations, refunds and reporting. Run regression tests before rollout. Deployment requires approval.

## 28 Dec 2026 - Customer shopping UI, phase 2

- [x] Scoped shop styles, department CTAs and limited homepage previews. Reuse catalog, price guide, seller selection, cart validation and checkout lock.
- [x] URL-based filters, scoped searches and sorting, incremental product grids. Feast kitchen and partner views. Mart product and store views. Keep orders and permissions unchanged.
- [x] Isolated browser fixtures at 320, 360, 390, 430, 768, 1024, 1366 and 1920 px. Verified cart quantities and seller selection with sample responses. Removed fixtures after testing.
- [ ] Verify real catalog, vendor and kitchen availability, pack pricing, address changes and COD on connected test environment. Run database-backed tests.
- [ ] Publish menus by date with cutoff, capacity, advance orders and slots. Enable enrollment when supported. Add verified ratings, cuisine, operating hours, cover photos, popularity, ETA and seller comparisons once public API returns reliable data and standardized variant identities.
- [ ] Verify cross-city kitchen operations and financial separation independently. Customer UI changes do not implement operational delegation or accounting.

## 28 Dec 2026 - Static photography and Operations conversion

- [x] Replace department slideshow with three local WebP compositions. Keep promotional hero and source assets. Add service descriptions, address prompt and Daily preview with enrolment explicitly unavailable.
- [x] Audit. Workspace gates platform access through admin-session and AdminSessionGuard. Auth middleware matches the signed role to the active user. Employee access uses OrganizationMember, active approved organizations and branch scope. Branch permissions come from getAuthorizedStores. Switching identity clears cached workspace selection.
- [x] Convert own-store navigation at /store-admin to ORGANIGO Operations. Retain existing permissions, branch codes, partner and franchise portals. Employee access now projects city for already authorized stores. No account or schema migration.
- [x] Reuse operations, catalog, kitchen, orders, packing, dispatch, reports and support. Combine Harvest and Mart in the existing shared stock tool. Vendor desk stays permission gated.
- [ ] Operational subscription management, separate restaurant and grocery tools, department reports and verified kitchen capacity require scoped APIs. Maintain separate ledgers for owned, partner and franchise sales.
- [ ] Account audit in authorized environment. Record legacy user ID, masked phone, active memberships and branch IDs, permissions, sessions and references in orders, accounts and audit logs. Never copy credentials into the tracker.
- [ ] Owner dual-context work. Existing single-role tokens cannot represent both contexts. Require explicit scoped grants, separately issued and revocable Operations sessions, fresh Super Admin login with existing MFA, membership revalidation and audit events. Deny governance access from Operations even when the owner has both grants.
- [ ] Verify isolated replacement login, cross-city and partner denials, COD rollback, stock updates and dispatch before revoking obsolete grants or deactivating legacy staff. Preserve history. Permanent deletion requires separate approval.
- [ ] Rollback by reverting the UI and additive employee city projection. No accounts or historical data were changed. Keep previous staff access until verified replacement works.

## 29 Dec 2026 — Company Control Centre and customer CMS footer (initial local-review increment)

- [ ] Company audit: existing workspace, grouped navigation, session guard, organization/store, vendor, customer, catalogue, kitchen, offers, subscription, security, CMS and monitoring routes identified. Existence is not evidence of working end-to-end features.
- [ ] Company overview: owner-only date/store/city order cohort aggregation, compact KPI grid and filtered store performance. Read-only; no revenue recognition, refunds, approvals, financial authority or operations permission changes.
- [ ] Customer footer: Harvest/Feast/Mart links, DAILY+ preview and own-meals links, dynamic active root category navigation, active service-city metadata, existing published titles/sections, approved CMS partner/career images with icon fallbacks, and responsive details panels.
- [ ] Existing legal and company content retained; actual published records and policy completeness must be verified before removing any remaining legacy copy. Existing backend default content is not an approved CMS migration.
- [ ] Verification: five new isolated unit tests passed; changed JSX parsed; component-only Vite fixture build passed. Full project build, authenticated API/database and device/browser checks remain pending. No production data changes or deployment.
- [ ] Next company phases: city/store launch gates, manager and employee authority, budgets/cumulative limits, exceptional approvals, actual subscription/partner accounting, quality and finance reports, CMS link controls and security/system integration. Require explicit business configuration and isolated tests.
- [ ] Next footer phases: verify real published page completeness, support/partner/career workflows, approved media, configurable navigation visibility, actual mobile/desktop screenshots, and regression tests.
- [ ] DAILY+ customer marketplace Phase 3 remains queued until the two requested areas are verified. No payment or subscription activation enabled.
