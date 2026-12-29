# DAILY+ Phase 2 — Backend foundation

Baseline: GitHub main bccc8dedb5c1733e898f61cb9baa229c41ba7446 (Phase 1).
This is a local review patch, not a deployment or launch authorization.

## Implemented
- Extend the existing Subscription model without migrating or deleting legacy drafts.
- Store immutable enrollment terms, server-derived catalog pricing, saved delivery address and schedule snapshots. Quote amounts are integer paise and represent product estimates, not final bills.
- Model date-specific draft occurrences, unpaid payment preferences and append-only zero-balance ledger events. Requested deliveries are not paid entitlements.
- Reuse Phase 1 schedule/cutoff and pricing policies and the same branch/product/price/pack validation for admin and customer pathways.
- Atomic draft persistence using MongoDB transactions, required unique indexes and per-customer idempotency keys. Replays with identical terms return the existing draft; changed terms conflict.
- Customer-only APIs: GET /api/subscriptions/mine, GET /api/subscriptions/mine/:id and POST /api/subscriptions/drafts. Reads are ownership scoped, paginated and do not expose the private address snapshot or request hash.
- Validate saved address ownership, branch/vendor availability, delivery distance, active stock identity, available quantity and server-derived quote. No customer-provided amounts or organization identity are accepted.

## Launch safeguards
- Phase 1 offers remain DRAFT. There is no publication path in this patch. Customer draft submission remains closed by default and also requires a genuinely published offer; do not set DAILY_PLUS_DRAFT_ENROLLMENT_ENABLED=true yet.
- COD per delivery and VERIFIED_ADVANCE are preferences only. The actual payment record is UNPAID, received amount 0, paid entitlements 0. The legacy subscription payment fields remain COD/PER_DELIVERY placeholders; use enrollment.paymentPreference for the draft preference.
- Advance verification, entitlement credit/debit after verified payment, refunds, partner settlements, scheduler, inventory reservation, actual delivery/order creation, capacity booking and final tax/delivery billing are NOT implemented or enabled.
- No customer-unavailable charge is implemented. Amount, rules and disclosure require separate approval.
- Ledger history is protected by model middleware; production database permissions and backup/reconciliation controls are still required.
- No frontend, cart, checkout, existing testing domain or existing admin permissions changed.
- No live MongoDB data touched. New collections/indexes must be ready before future enrollment; persistence fails closed if unique indexes are absent.

## Verification
Run from repository root:
```sh
node --test backend/tests/subscriptionEnrollment.test.js backend/tests/subscriptionEngine.test.js backend/tests/subscriptionDraftPolicy.test.js backend/tests/subscriptionPricing.test.js backend/tests/subscriptionValidation.test.js
```
73 passed, 0 failed, 1 skipped (isolated transaction integration test). Changed JavaScript files passed syntax checks. No live DB, complete backend or frontend production build verified. The integration test requires an isolated loopback MongoDB replica set via COMMERCE_TEST_URI; never use the live database. Existing subscription offer API integration suite should also be run there before release. No visual changes/screenshots are applicable to this phase.

## Next phase
Customer marketplace UI, real published-offer discovery and checkout previews. Before activation, finish and test payment verification, monetary/entitlement accounting, policies, capacity, production database indexes, authorization and scheduler isolation. Keep advance payment and charges disabled until separately approved.
