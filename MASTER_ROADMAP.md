# ORGANIGO | 30-day MVP plan

Day 1 is the audit and foundation sprint. Each later day is a target subject to the release gates. Track evidence in PROGRESS.md. Keep mobile, web and operations on one versioned API.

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

Block 3 | base 691ebbd | Next - Implement branding while keeping the two incident checks open.

Block 4 | base 48ae3ce | Next - Day 1 desktop landing then Day 2 shopping and Day 3 responsive checks. No deploy.

Desktop landing | base 90c2d95 | Next - Check production OTP safety before Day 2 shopping.

OTP isolation and local Vite | base 4cd0762 | Next - Day 2 shopper mode switch with existing service URLs and location-scoped inventory.
