# Branch audit | 19 December 2026

## 2026-12-19 | Storefront design

Local main design checkpoint follows 9eea217. Rollback branch backup/pre-design-9eea217. No remote update in this block.


Live GitHub tips verified against the desktop bundle. Counts compare each tip with main 6914978. Files count changes from the merge base. Local mirror origin refs are stale.

| Source | Branch | Tip | Ahead | Behind | Files |
|---|---|---|---:|---:|---:|
| desktop | backup-before-redesign-20261214 | 4e65d47 | 0 | 118 | 0 |
| desktop | backup/before-rbac-20261218-111803 | 7f25d5a | 0 | 7 | 0 |
| desktop | backup/before-rider-finance | 9a5ab6c | 0 | 43 | 0 |
| desktop | backup/before-rider-management-20261216 | fa74f2a | 0 | 49 | 0 |
| desktop | backup/before-store-admin-management | eb8f2c0 | 0 | 44 | 0 |
| desktop | backup/local-before-rider-integration | 333577f | 0 | 55 | 0 |
| desktop | backup/main-before-store-management-20261218_131816 | 7f25d5a | 0 | 7 | 0 |
| desktop | backup/pre-cleanup-main-20261217-110628 | 4d6dcc5 | 0 | 15 | 0 |
| desktop | backup/pre-cleanup-release-20261217-110628 | 1d7e41f | 1 | 34 | 1 |
| desktop | backup/pre-code-optimization-20261216 | f32d809 | 0 | 46 | 0 |
| desktop | backup/pre-deployment-20261216-145356 | 9a5ab6c | 0 | 43 | 0 |
| desktop | backup/pre-deployment-20261216-145356-main | 6914978 | 0 | 0 | 0 |
| desktop | backup/rider-login-before-management | d8fce7f | 0 | 48 | 0 |
| desktop | backup/rider-management-phase1-20261216 | 0ca4dab | 0 | 47 | 0 |
| desktop | backup/store-security-optimized-20261216 | 6521da2 | 0 | 45 | 0 |
| desktop | development/day1-mvp-20261218 | 0588637 | 6 | 0 | 59 |
| desktop | development/multi-store | c94b0b8 | 0 | 42 | 0 |
| desktop | feature/store-role-permissions | 3f3fb9b | 0 | 6 | 0 |
| desktop | main | 6914978 | 0 | 0 | 0 |
| desktop | release/testing-20261216-145448 | 1d7e41f | 1 | 34 | 1 |
| github | backup/day1-6914978 | 6914978 | 0 | 0 | 0 |
| github | backup/pre-commerce-foundation-20261215 | e3e649f | 0 | 60 | 0 |
| github | backup/pre-multi-store-release-20261215 | f404b3d | 0 | 83 | 0 |
| github | backup/pre-rider-dashboard-20261216 | 57e2166 | 0 | 55 | 0 |
| github | development/corporate-hero | ac432ce | 5 | 117 | 4 |
| github | development/day1-mvp-20261218 | cff1259 | 7 | 0 | 60 |
| github | development/multi-store | c94b0b8 | 0 | 42 | 0 |
| github | feature/store-role-permissions | 3f3fb9b | 0 | 6 | 0 |
| github | main | 6914978 | 0 | 0 | 0 |
| github | release/testing-20261216-145448 | 1d7e41f | 1 | 34 | 1 |
| mirror | backup/day1-local-51ab0b3 | 51ab0b3 | 5 | 5 | 17 |
| mirror | catalog-services | 51ab0b3 | 5 | 5 | 17 |
| mirror | development/day1-mvp-20261218 | 4b80bfd | 12 | 5 | 70 |
| mirror | franchise-partner | baad1e3 | 5 | 12 | 38 |
| mirror | release/testing-20261216-145448 | 1d7e41f | 1 | 34 | 1 |
| mirror | speed-main | ff48fad | 19 | 34 | 84 |
| cached | backup-before-redesign-20261214 | 4e65d47 | 0 | 118 | 0 |
| cached | backup/before-rider-finance | 9a5ab6c | 0 | 43 | 0 |
| cached | backup/before-rider-management-20261216 | fa74f2a | 0 | 49 | 0 |
| cached | backup/before-store-admin-management | eb8f2c0 | 0 | 44 | 0 |
| cached | backup/local-before-rider-integration | 333577f | 0 | 55 | 0 |
| cached | backup/pre-code-optimization-20261216 | f32d809 | 0 | 46 | 0 |
| cached | backup/pre-deployment-20261216-145356 | 9a5ab6c | 0 | 43 | 0 |
| cached | backup/pre-deployment-20261216-145356-main | 32c658f | 0 | 34 | 0 |
| cached | backup/rider-login-before-management | d8fce7f | 0 | 48 | 0 |
| cached | backup/rider-management-phase1-20261216 | 0ca4dab | 0 | 47 | 0 |
| cached | backup/store-security-optimized-20261216 | 6521da2 | 0 | 45 | 0 |
| cached | development/multi-store | c94b0b8 | 0 | 42 | 0 |
| cached | main | f765a85 | 0 | 5 | 0 |
| cached | release/testing-20261216-145448 | 1d7e41f | 1 | 34 | 1 |
| refs | stash | d9eb7d2 | 7 | 12 | 38 |


## 19 December | paused at owner request

Local consolidation/dec19 from GitHub cff1259. Backups checkpoint-dec19.bundle and desktop-dec19.bundle verified. Keep main 6914978 unchanged until approval. Both Git providers trigger deployments (Vercel also previews). No push or deployment. After approval and safe consolidation use main. For every block audit, checkpoint, develop, clean references, secure, test, update seven logs, verify locally and deploy only with approval.
Store permissions and multi-store already included. Adapted corporate navigation and safe section lookup, consolidated repeated brand card. No tracked files deleted. Reject obsolete release auth and retain backups. Added exact browser origin checks. Set CORS_ORIGINS for approved HTTPS clients before rollout. Verify SMS and testing configuration. Never enable developer OTP in production.
Clean sandbox build, lint, 16 web and 86 API passed, plus one new corporate render test separately. Both dependency audits zero after lock updates and minimatch compatibility override. Four replica tests skipped. Download stopped to conserve usage. Next resume disposable replica checks, final lint including new test and owner approval. No business data changes.

## Testing release | 19 December 2026

Owner approved first main consolidation and local, Vercel and Render testing release. Use main going forward. Previous GitHub main 6914978, development cff1259, local checkpoint 947c641. Keep backups. No business data changes. Reuse previous checks including the new corporate test and its completed lint. The isolated replica run is separate. Redact unexpected errors on hosted testing and configure the exact testing website origin. Test OTP remains restricted to opted-in nonproduction testing DB. Do not launch production.
Next verify releases by commit and continue Day 3. Check git log -1 for current revision.


## 2026-12-19 | Testing URL update

Approved testing release from main. Local backup backup/pre-shop-urls-fec9555. Prior testing baseline 9eea217.


## 2026-12-19 | Customer and operations integration

Retained ee913af database network fix. Local backup/pre-rider-ee913af and verified dec19-work-recovery.zip preserve desktop and design changes. Adapted services and shopping steps into a single landing page.

## 2026-12-19 Customer care and cart

main builds on 05f343e. Local recovery branch backup/pre-customer-care-05f343e. Preview files excluded.

## 2026-12-19 Login and cart

main checkpoint 585ac38 before login design.

## 2026-12-19 Department photography

main checkpoint 8650f86.

Brand copy review at 2ee924f. Replaced two hardcoded delivery slogans with labels. Keep existing configurable branding pending original copy approval.

## 2026-12-19 Tagline

main rollback checkpoint a9ef217.

## Account layout refresh

Preserved README b5f85cb. Recovery branch backup/pre-account-a790374.

## Customer OTP

Rollback 753024b. No local environment files included.

## Account and cart navigation

Main checkpoint 056818b, local backup/pre-account-menu-056818b. UI only.

## Shared desktop header and storefront photography

Main checkpoint 112c10b, backup/pre-polish-112c10b.

## Editorial photography and About

Main checkpoint b243928, local backup/pre-story-b243928.

## Compact login

Rollback checkpoint 4074e0f on main.

## Storefront login dialog

Rollback checkpoint dfb98eb on main.

## Phone field focus

Rollback 3ba24b4.

## Staff sign-in pages

Rollback checkpoint 670c1d0 on main.

## Account header and orders

Rollback checkpoint c78434c on main.

## Mobile cart and profile

Rollback checkpoint 8f44129.

## Delivery location

Backup backup/location-3875d61 on main before address changes.

## Shared map access

Backup backup/maps-f605ced.

## Master catalogue and inventory (2026-12-21)

Base 309a566 on main. Local rollback branch backup/catalog-309a566. No branch merges.

## Fresh packs (2026-12-21)

Local backup/packs-bfadebb. Keep gram inventory disabled before reverting code. Reconcile outstanding orders before rollback.

## Responsive catalogue review (2026-12-21)

Local checkpoint backup/mobile-0f21fcf precedes responsive catalogue work. Pending design review.

## Department rollout - 2026-12-21

Checkpoint backup/catalog-013af72 before department work on main. Temporary QA scripts and user sessions excluded.
