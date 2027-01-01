# Task 12 — Accounting period posting control

Company-scoped inclusive locked-through date (IST), versioned and audited. Closing today stops new current-date vouchers until a subsequent IST date or explicit reopening. Previously posted retry and recovery operations remain available. Existing journals and statements are not rewritten. Ordinary reversals are new dated vouchers; historical balances are not modified. No annual closing, carry-forward, GST or automatic sales integration. Dedicated posting workflows added later must reuse the company transaction lock and period guard. Reopening clears the cumulative lock only through an explicit authorized action with reason. No migration of live data on installation.

Verify unit and isolated integration tests, both builds and browser testing before deployment. Do not test lock/reopen on production customer data.
