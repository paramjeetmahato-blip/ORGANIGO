# ORGANIGO | 30-day MVP plan

Day 1 is the audit and foundation sprint. Each later day is a target subject to the release gates. Track evidence in PROGRESS.md. Keep mobile, web and operations on one versioned API.

| Day | Deliverable | Acceptance check |
|---|---|---|
1 | Baseline, backups, permissions, branding and security review | Compare refs, run suites, record blockers |
2 | Catalog and rider regression lab | Reproduce with isolated store, approval and GPS fixtures |
3 | Tenant boundaries, central and department staff permissions | Deny cross-store reads and writes |
4 | MFA, session lifecycle, OTP and CORS | Deny production test access and replay |
5 | Brand management and media | Super Admin publish, audit, rollback and fallback |
6 | Separate desktop landing page | Brand, city and shop entry on wide screens |
7 | Desktop and mobile shopping home | Real licensed product photos and stable mobile layout |
8 | Fresh, Food and Market modes | Deep links and correctly scoped search |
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
