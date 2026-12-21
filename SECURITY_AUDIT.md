# SECURITY_AUDIT

## 2026-12-19 | Storefront design

Presentation only. No auth, API or database changes. Fixed photo origins with no-referrer. No new security audit run.


## 19 December | paused at owner request

Local consolidation/dec19 from GitHub cff1259. Backups checkpoint-dec19.bundle and desktop-dec19.bundle verified. Keep main 6914978 unchanged until approval. Both Git providers trigger deployments (Vercel also previews). No push or deployment. After approval and safe consolidation use main. For every block audit, checkpoint, develop, clean references, secure, test, update seven logs, verify locally and deploy only with approval.
Store permissions and multi-store already included. Adapted corporate navigation and safe section lookup, consolidated repeated brand card. No tracked files deleted. Reject obsolete release auth and retain backups. Added exact browser origin checks. Set CORS_ORIGINS for approved HTTPS clients before rollout. Verify SMS and testing configuration. Never enable developer OTP in production.
Clean sandbox build, lint, 16 web and 86 API passed, plus one new corporate render test separately. Both dependency audits zero after lock updates and minimatch compatibility override. Four replica tests skipped. Download stopped to conserve usage. Next resume disposable replica checks, final lint including new test and owner approval. No business data changes.

## Testing release | 19 December 2026

Owner approved first main consolidation and local, Vercel and Render testing release. Use main going forward. Previous GitHub main 6914978, development cff1259, local checkpoint 947c641. Keep backups. No business data changes. Reuse previous checks including the new corporate test and its completed lint. The isolated replica run is separate. Redact unexpected errors on hosted testing and configure the exact testing website origin. Test OTP remains restricted to opted-in nonproduction testing DB. Do not launch production.
Next verify releases by commit and continue Day 3. Check git log -1 for current revision.


## 2026-12-19 | Testing URL update

Explicit public storefront rewrites only. No API or permission change.


## 2026-12-19 | Customer and operations integration

JWT algorithm restricted. Rider read and status responses use privacy serializer and branch checks. Declines release assignment with audit history. Scoped notification API. No fixture or DB changes deployed. Test real role separation, notification delivery and payment callbacks before launch.

## 2026-12-19 Customer care and cart

Support requires customer ownership or Super Admin role. Limit 15 sends per minute per user, 600 characters, last 100 messages per thread. Test mocks authentication and database. Review retention and account erasure before production.

## 2026-12-19 Login and cart

Login presentation only. No OTP or API permission changes.

## 2026-12-19 Department photography

Presentation images only. Existing referrer policy retained. No changes to store inventory.

Brand copy review at 2ee924f. Replaced two hardcoded delivery slogans with labels. Keep existing configurable branding pending original copy approval.

## 2026-12-19 Tagline

No authorization changes. Published revisions retain precedence.

## Account layout refresh

Masked sidebar phone. No access or data mutations changed.

## Customer OTP

Customer login and signup use four digits with lower entropy. Keep strict limits and review before launch. MFA and password reset remain six digits.

## Account and cart navigation

No changes to auth, API or data. Local fixtures excluded from release.

## Shared desktop header and storefront photography

Presentation only. No change to OTP, permissions or database. Remote photos use no-referrer and service fallback.

## Editorial photography and About

Branding role, invalid image host, stale writes, quota and legacy restore tested with mock revisions. No changes to auth.

## Compact login

No changes to authentication logic or demo access.

## Storefront login dialog

Only shopping routes may be selected as background. Auth checks unchanged.

## Phone field focus

CSS only, keyboard focus retained.

## Staff sign-in pages

UI only. Role checks, rider password and admin Authenticator flow unchanged.

## Account header and orders

No backend or payment state changes. Fixtures excluded.

## Mobile cart and profile

Profile summary masks phone. Checkout and access controls unchanged.

## Delivery location

Use separate browser keys restricted by website and API. No credentials committed. No billing activation. Coordinates checked before reverse lookup.

## Shared map access

Validated coordinates only. External URLs exclude personal contact details. Existing tracking visibility conditions retained.

## Master catalogue and inventory (2026-12-21)

Review requires superadmin and current timestamp. Branch permissions guard rates. Tested rejected self-approval, restore and unauthorized store reads. No live payment changes.

## Fresh packs (2026-12-21)

Server validates quantities, costs and store scope. Reprices against saved options and checks combined stock. Tests use temporary local data only.

## Responsive catalogue review (2026-12-21)

Product form and approval checks used disposable local inventory only. No Atlas changes or auth changes.

## Department rollout - 2026-12-21

Reordering checks Super Admin scope and list versions inside a transaction. Linked images resolve active library entries server-side. Store prices remain separate from shared pack suggestions. Tested cross-store rejection on a local replica.
