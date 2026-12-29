# DAILY+ — Phase 1: audit, draft policy and schedule simulation

Baseline: GitHub main `4b4bad243b1b87b86c35dcd164437d2e1c489435`.
The existing Windows working directory is not mounted; implementation is an incremental patch against the exact GitHub files. No live database writes or deployment were made.

## Existing architecture
- Homepage: MarketplaceSections.jsx and MealsDaily.css already show three approved categories. Retain the Preview label and existing presentation until real enrolment, checkout and fulfilment are ready.
- SubscriptionOffer holds product, store price, pack and branch references, draft purchase settings, frequencies, discounts, capacity and pause/skip permissions.
- Subscription holds a customer draft and pricing/frequency information; its validation explicitly prohibits activation and next-delivery scheduling.
- Existing subscriptionSchedule handles daily, alternating, weekly, monthly and custom weekdays. Existing subscriptionPricing and subscriptionPricePolicy enforce margin and confirmation rules in integer paise.
- subscriptionOffers router uses authenticated admin/superadmin, MANAGE_PRODUCTS and MANAGE_INVENTORY, approved organizations and scoped branches. It validates catalog, variants, pack yield, store price and inventory; saves the draft with version and security audit in a MongoDB transaction.
- Existing SubscriptionEditor is mounted from ProductInventory and StoreCommerce; reuse it instead of a duplicate dashboard. Super Admin access is via existing scoped authorization.
- Ordinary Order route validates delivery address/plan, prices and stock; uses transactional stock movement, COD and existing online test flow. This is not a verified subscription prepayment integration.
- Existing Order has rider and store linkage, and rider privacy/assignment controls. No recurring delivery generation was found in the audited subscription code.
- Existing web push routes and consent/device system must be reused later. Do not send synthetic subscription events.

## This increment
- Optional schedulePolicy on the existing SubscriptionOffer; null for older drafts. Draft-only category, selectable delivery counts, named time slots, previous-day/same-day cut-off, max pause duration. These are draft store/offer policies, not automatically approved global defaults.
- Same existing PUT endpoint persists policy through existing transaction, version and security audit; old clients omitting the field preserve it. No migration, collection duplication or index change.
- POST /api/subscription-offers/stores/:branchId/prices/:priceId/packs/:pack/schedule-preview is authenticated, store-scoped and read-only. Simulates dates, cut-off in Asia/Kolkata, skip/vacation overlaps and extension until the target number of scheduled deliveries is reached. Reporting is hypothetical; not a paid balance, capacity reservation or confirmation.
- Admin editor now supports draft policy configuration and simulation. Initial proposed delivery counts 7/15/30; actual slot times must be entered. Existing minimumDurationDays remains legacy calendar-duration setting, not paid allowance.
- Server rejects invalid scope, unsupported fields, frequencies/slots/counts, malformed dates, duplicate skips, ineligible skip dates, and past cut-off. A combined adjacent/overlapping vacation cannot exceed maxPauseDays.
- The active customer subscription schema, checkout, orders, stock, payments, homepage and notification architecture remain untouched.

## Decisions
Owner approved both COD per delivery and verified advance payment (advance remains unavailable until verification implemented). COD represents scheduled delivery count, not prepaid money. Advance must have a separately verified financial record and paid entitlement ledger before activation. Customer-unavailable charges may be applied only after specific disclosed policy (amount, conditions, evidence, refund/credit rules) is approved. No automatic charge, refund, credit or entitlement settlement in this increment. Cut-off values and cancellation policy must be approved by store/company before publication. No AutoPay/auto-renewal or unsupported gateway.

## Remaining incremental phases
1. Approve draft publication authority, store service-zone/slot capacity config, allowed variants and pricing/tax/fee policy. Add explicit approval state without replacing existing offer records.
2. Extend Subscription with offer and immutable address, schedule, policy and payment snapshot. Add occurrence and append-only ledger models only where the existing schema has no equivalent. Store unique occurrence keys and transactional capacity counters; no payment or order until verification.
3. Actual public marketplace, plan builder, checkout, My Subscriptions and customer changes, strict customer ownership and backend quotes. For COD use confirmed current dynamic price or agreed eligible fixed price. For advance, no activation until verified receipt and unique payment record; no arbitrary wallet.
4. Persistent scheduler with transactional occurrence claims, idempotent Order link, stock reservation/consumption and safe retry; reuse order authorization and serviceability. Skip/pause/undo modify only eligible future occurrences atomically and preserve entitlement where appropriate.
5. Store-scoped operational schedule, forecasts, rider batches, failure/settlement, Super Admin analytics and partner isolation; only actual records count.
6. Consent-based notifications, payment and refund reconciliation, end-to-end separate test database plus full production build and mobile/desktop screenshots before enabling publication.

## Verification
64 isolated unit/model tests passed (draft policy, existing schedule engine, pricing and validation). Existing API integration suite extended for validation, old-client preservation and read-only scoped preview; requires an isolated local MongoDB replica set via COMMERCE_TEST_URI and was not executed here. Actual editor module compiled with Vite 8.4.4 in a minimal fixture. Full application production build, authenticated admin visual review and actual API transaction testing remain required on the local project. This patch is not an activation of DAILY+.
