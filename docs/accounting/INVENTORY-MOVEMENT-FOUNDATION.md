# Inventory movement foundation (before GRN)

- Existing StockMovement and Inventory models are reused. New branch stock adjustments and scoped order reservations/releases create physical quantity history in the same MongoDB transaction as the stock change.
- Listing and pricing APIs keep their existing authorization and stale revision checks. Price/availability-only edits produce no quantity movement. A zero-stock pack-to-gram conversion is not a movement; subsequent increases are recorded in grams.
- Checkout creates the order ID before reserving stock, so cancellation and payment expiry can reference the original order. Multiple raw packs may share a stock row; each movement records its actual preimage and resulting quantity.
- History includes organization, branch, product, optional variant, unit, quantities and reference. Manual actor is taken from the authenticated route. Order movement leaves performedBy null rather than attributing a system/admin release to a customer.
- An audit write failure aborts the caller's transaction; no silent stock changes are accepted on these paths.
- Existing historical balances are not backfilled or treated as opening stock. Unscoped legacy Product.stock remains outside this audit. The audit is physical quantity only, not monetary valuation, purchase receipt, GST, COGS, supplier payable, or sales recognition.
- No change to live data during installation. Before enabling value accounting, reconcile pre-existing stock and legacy paths, design valuation and journal integration, and run regression/concurrency tests. No destructive changes or deployment are included.
