# Multi-store development

Deploy the frontend and backend as a pair to an isolated test environment. Set VITE_API_BASE_URL to that backend before building. For local Vite proxy use an empty value. Keep developer OTP, test merchants and test data separate from real users.

## Store setup

Without COMMERCE_BRANCH_ID, the storefront uses CHAIBASA_MAIN, existing catalogue prices and product stock. Fees start at zero. Set COMMERCE_BRANCH_ID to the Mongo ID of an active branch under an active approved organization to use its hub, delivery radius, rates and stock. Configure the base delivery settings first. The global delivery switch remains effective. Each storefront currently serves one branch. Customers cannot choose a lower-priced branch by editing a request.

In Super Admin → Delivery, select a store and edit service charges. Configure pack prices and stock before switching a storefront. Missing prices or inventory hide products. Branch rates are per master pack (PIECE); gram/millilitre conversion and variant-specific checkout are not enabled. Master catalogue and order management remain global. Do not onboard independent tenant staff without scoping legacy admin endpoints.

Service amounts are integer paise. Distance fees round once. Free delivery uses the pre-coupon merchandise total. One fixed coupon per store, no redemption limits. The configurable GST percentage applies only to service fees. Product prices are assumed inclusive. Downloaded PDFs are order summaries, not statutory tax invoices. Test refunds are full amount only on delivered Cashfree sandbox orders with verified matching receipts. Use Payments to check the outcome if confirmation is delayed.

## Verification

Run node --test tests/*.test.js test/*.test.js from backend. COMMERCE_TEST_URI is optional and must be a disposable localhost replica set such as mongodb://127.0.0.1:27017/?replicaSet=rs0. The test creates a randomly named database and removes only that database. Never use the live URI.

Before any rollout test two-device guest merge and stock concurrency, verify database backup and unique indexes, check old product identifiers for duplicates, and run checkout and refunds with sandbox credentials. Keep the current deployment until those checks pass.
