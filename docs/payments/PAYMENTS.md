# ORGANIGO testing payments

## Cash on delivery

A delivered order does not imply payment. In Admin → Payments, select **Delivered · cash due**, check the order number and amount, and choose **Record cash** only after receiving the full amount. Confirming writes the time, staff ID and receipt ID against that order. A second collection is rejected. Export CSV includes the filtered orders, including any unpaid rows. The total is the server-calculated product subtotal. Tips, donations and additional fees are excluded.

## Cashfree sandbox

Online checkout is off by default. This integration is limited to the `organigo_testing` database and the sandbox host. Do not enter production credentials. Configure the following on the backend only through the hosting secret manager.

| Variable | Value |
| --- | --- |
| CASHFREE_SANDBOX_APP_ID | Cashfree test app ID |
| CASHFREE_SANDBOX_SECRET | Matching test secret |
| CASHFREE_SANDBOX_ENABLED | true |

Deploy the backend and frontend together. Verify the merchant dashboard permits the test website domain. Check that GET `/api/orders/payment-options` returns `{"sandbox":true}`. This only checks configuration. Verify the actual credentials using a sandbox checkout.

1. Use a test customer with a saved address in range. Choose **Pay online** at checkout.
2. In My Orders choose **Pay · Test** for the reserved order. Use Cashfree test instruments only. The gateway receives an order-specific ID and a sample phone number.
3. Check that a successful payment shows Paid with a CF-TEST order reference in Admin → Payments. The server verifies the order ID, amount, currency and paid status. The timestamp reflects verification time.
4. Close a test checkout before paying. Retry from the same order. Verify the payment status before starting another attempt. A pending order cannot be dispatched.
5. Let a reservation expire. Check the stock is restored once. Reconciliation runs every minute while the API is awake or on **Check status**. If the provider cannot confirm an initiated order, stock can stay reserved until the provider responds. Resolve open payments before disabling the integration.

Run `node --test backend/test/payments.test.js` from the repository root. These tests use simulated responses and do not move money.

## Scope

The ledger shows order-level results, not bank settlements or each failed attempt. The test flow does not issue refunds or transfer funds. A production rollout needs merchant activation, production-specific order verification, signed webhooks, refund handling and settlement reconciliation. Keep developer OTP disabled for production.

[Cashfree hosted checkout](https://www.cashfree.com/docs/payments/online/web/redirect) · [Create order](https://www.cashfree.com/docs/api-reference/payments/latest/orders/create-order) · [Get order](https://www.cashfree.com/docs/api-reference/payments/latest/orders/get-order)
