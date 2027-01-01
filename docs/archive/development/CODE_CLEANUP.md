# CODE_CLEANUP

## 2026-12-19 | Storefront design

Shared department photo component for landing and shopping. Replaced page styles in place. No files or data deleted.


## 19 December | paused at owner request

Local consolidation/dec19 from GitHub cff1259. Backups checkpoint-dec19.bundle and desktop-dec19.bundle verified. Keep main 6914978 unchanged until approval. Both Git providers trigger deployments (Vercel also previews). No push or deployment. After approval and safe consolidation use main. For every block audit, checkpoint, develop, clean references, secure, test, update seven logs, verify locally and deploy only with approval.
Store permissions and multi-store already included. Adapted corporate navigation and safe section lookup, consolidated repeated brand card. No tracked files deleted. Reject obsolete release auth and retain backups. Added exact browser origin checks. Set CORS_ORIGINS for approved HTTPS clients before rollout. Verify SMS and testing configuration. Never enable developer OTP in production.
Clean sandbox build, lint, 16 web and 86 API passed, plus one new corporate render test separately. Both dependency audits zero after lock updates and minimatch compatibility override. Four replica tests skipped. Download stopped to conserve usage. Next resume disposable replica checks, final lint including new test and owner approval. No business data changes.

## Testing release | 19 December 2026

Owner approved first main consolidation and local, Vercel and Render testing release. Use main going forward. Previous GitHub main 6914978, development cff1259, local checkpoint 947c641. Keep backups. No business data changes. Reuse previous checks including the new corporate test and its completed lint. The isolated replica run is separate. Redact unexpected errors on hosted testing and configure the exact testing website origin. Test OTP remains restricted to opted-in nonproduction testing DB. Do not launch production.
Next verify releases by commit and continue Day 3. Check git log -1 for current revision.


## 2026-12-19 | Testing URL update

Shared department and isShop helpers replace root-only checks. No files removed.


## 2026-12-19 | Customer and operations integration

Moved BrandManagement and brand CSS into admin and common styles after checking imports. Reused storefront components. Merged duplicated landing content. Removed unused exception bindings, deferred initial notification refresh and corrected account placement. No business records changed.

## 2026-12-19 Customer care and cart

Retained existing FAQ, checkout and floating cart. Shared conversation component. No files deleted.

## 2026-12-19 Login and cart

Removed redundant Home and Header mounts behind login and static badge markup.

## 2026-12-19 Department photography

Shared image component now selects by page. No asset deletion.

Brand copy review at 2ee924f. Replaced two hardcoded delivery slogans with labels. Keep existing configurable branding pending original copy approval.

## 2026-12-19 Tagline

One shared JSON change. No duplicate page literals.

## Account layout refresh

Removed redundant address labels, drawer footer and duplicate profile controls.

## Customer OTP

Separate customer code helpers from existing MFA and reset validation.

## Account and cart navigation

Removed repeated support hero, duplicate mobile tabs and expanded header cart text. No files deleted.

## Shared desktop header and storefront photography

Removed duplicate chat title, multi-photo login arches and landing collage. No files deleted.

## Editorial photography and About

Reused existing DepartmentPhoto, Brand Management and About components. Replaced generic copy. No files deleted.

## Compact login

Removed split panel caption and associated CSS.

## Storefront login dialog

Scoped fixed position fix and disabled login entry animation to avoid clipping. No files deleted.

## Phone field focus

Excluded the inner login phone input from duplicate orange focus styling.

## Staff sign-in pages

Replaced src/styles/rider/RiderLogin.css with src/styles/common/WorkspaceLogin.css and removed old admin theme after checking references. Signup styles retained.

## Account header and orders

Shared location dialog across headers and simplified order rows.

## Mobile cart and profile

Removed mobile header cart and aligned floating cart breakpoint.

## Delivery location

Shared reverse geocoding across header and address editor. Kept legacy map for fallback.

## Shared map access

Replaced duplicated map links and removed obsolete hub handler.

## Master catalogue and inventory (2026-12-21)

Reused product forms, shared stock editor and customer grid. No files deleted. New requests replace direct store publication.

## Fresh packs (2026-12-21)

Reused existing price editor, listing, cart, order and stock transaction. No deleted files or automatic inventory conversions.

## Responsive catalogue review (2026-12-21)

Shared department mapping and responsive admin styles across category and product lists.

## Department rollout - 2026-12-21

Keep legacy routes as aliases. Keep photo setting keys to avoid a destructive brand migration. No new parallel login or cart.
