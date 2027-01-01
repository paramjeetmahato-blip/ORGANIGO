# ORGANIGO accounting — Phase 1 checkpoint
Date: 2026-12-31

Based on the uploaded 20-file Accounting-Phase1 source export, not the live Windows checkout. The newer all-period Balance Sheet remains untouched for comparison. This patch introduces a separate historical Financial Statements tab.

| ID | Task | Status |
|---|---|---|
| P1-01 | Verify existing export formatting | Source reviewed; CSV regression test passed; PDF browser verification pending |
| P1-02 | Print | Browser-safe HTML print view implemented; browser verification pending |
| P1-03 | Historical balance sheet and FY earnings | Implemented; unit tests pass; API/browser verification pending |
| P1-04 | Detailed P&L | Ledger-level revenue and expenses, recorded COGS and net profit implemented. Department reporting, full operating profit and comparison reports pending |
| P1-05 | Cash flow | Exact reconciliation; known manual categories only; opening adjustments and unknown cash flows separately shown; API/browser verification pending |
| P1-06 | Statement exports | CSV implemented and unit-tested, PDF and print implemented; visual verification pending |
| P1-07 | Monthly/yearly comparisons | Pending |
| P2–P13 | Accounting foundation through production readiness | Pending; proceed after Phase 1 verification |
| ENV | Windows local repository and authenticated browser access | Blocked in current workspace |

Files: financeStatements service, financeStatementsUnit test, financialPrint and statementExport utilities, FinancialStatements page, financeStatementExports test, route/FinanceCentre/FinancialExportActions/financialReportExport/isolation test integrations.

Tests executed in scratch: 7 unit tests, all passed. Existing user's last 84 backend passes and build are historical, not verification of this patch. Full integration tests, frontend build and live browser checks must run on actual repo. No database write, Git push, deployment or new dependency.

## Phase 2B — Tasks 07–09 checkpoint
- Task 01–06: migration applied by owner; full backend suite 968/968 passed and both frontend builds passed (user terminal output, 31 Dec 2026). Live browser and relocated local launcher verification remain pending.
- Task 07–08: prepared all five custom ledger classifications and immutable group codes; standard 40-account chart retained. Asset/liability/equity groups are creation-only until authorized journal/opening workflows are implemented.
- Task 09: prepared scoped status change with reason, optimistic version checks, transactional posting lock and append-only ledger history. All previously posted ledgers (including reversed entries) cannot be deactivated. Standard accounts are protected. Directory includes lookup, classification/group/status filters and recent history.
- Accounting calculations and report coverage unchanged. Direct expenses are not automatically treated as COGS. General journal, opening balance, period locking and fiscal closing remain next.
- Scratch verification: 18 backend unit and 8 frontend recovery/export tests passed; JSX and backend syntax checked. Added isolated integration tests require actual repository execution; browser verification and complete regression/build must pass before marking tasks 07–09 complete. No live data, Git push or deployment performed.

## Task 10 — General journal voucher
- Owner-reported Task 07–09 verification: 100 accounting backend tests and 8 frontend tests passed; Super Admin build passed.
- Added non-cash multi-line journal (2–20 distinct accounts), exact paise balancing, server-side allowlist, read-only preview, current posting date, automatic JRN voucher, transaction-safe proof/audit, idempotent request and recovery fence, single reversal and shared ledger status lock.
- Standard cash/bank, tax, inventory, capital/equity, retained earnings, payable/receivable and other control accounts are intentionally excluded. Custom equity and backdated entries remain disabled pending dedicated opening balance and period-control workflows. No automatic sales, purchase, GST, payroll or bank feed posting introduced.
- Scratch validation: 22 backend unit and 10 frontend tests passed; JSX and JS syntax checked. New integration test is prepared for the actual checkout; complete backend suite, production build and actual browser verification remain pending. No live database writes, Git commit, push or deployment.

## Task 11 — Opening balance
- Owner-reported Task 10 verification: 105 accounting backend tests and 10 frontend tests passed; Super Admin build passed.
- Dedicated opening preview/post endpoints use current server date, mandatory supporting PDF (format checked; accounting accuracy remains a human review), company scope, exact paise, immutable JRN, idempotency, audit and recovery. Eligibility is computed on the server.
- One active opening is allowed before any ordinary company journal. A recorded opening can be reversed and replaced only while all company history consists of identified openings and their reversals. The shared company transaction lock serializes posting and correction; existing/legacy unidentifiable history fails closed. After any ordinary journal, both initial opening and opening reversal are blocked.
- Supports normal-side cash, bank, company-scoped custom asset/liability/other equity and retained earnings (including deficit). Owner capital requires one registered contributor with a credit; multi-owner historical capital allocation is not yet supported. Standard inventory, AR/AP, gateway, GST and other control accounts remain excluded pending their subledger migrations. Existing businesses with previously posted journals cannot use this cutover workflow. No backdated date, imported inventory quantities or real money movement.
- Scratch validation: 25 accounting backend unit tests and 10 frontend tests passed; syntax checked. Integration test covers preview, proof, concurrent opening, retry, correction and lock after activity. Actual Windows integration suite and build/browser verification remain pending. No live database writes, Git commit, push or deployment.

## Task 11A — Multi-owner opening capital
- Owner-reported Task 11 verification: 109 backend tests, 10 frontend tests and Super Admin build passed.
- Opening capital credit can now be allocated to multiple registered owners in exact paise; duplicate/unknown contributor and allocation sum mismatch fail closed. Legacy single-owner payloads and journals remain compatible. Allocation is immutable, owner-specific journal filtering and capital withdrawal floors include opening shares. Corrections reverse each original owner's share atomically; existing opening-period lock is preserved.
- Inventory valuation, GST opening credit/liability by registration, customer/supplier invoice-wise opening balances are not authorized via this workflow. They require dedicated operational subledger reconciliation, and domain-specific tests before posting. Existing companies with ordinary activity remain locked.
- Local unit/schema checks and guarded patch validation performed. Actual Windows isolated integration suite, builds and browser checks remain pending. No live journals, Git push or deployment.

## Task 11B — Opening subledger review (preparation only)
- Current exported operational source confirms stock quantities are branch/product/variant based, while purchase rates may be pack/weight based and do not establish carrying value. Received purchase dues and supplier openingBalance can overlap. Delivered unpaid orders are payment exceptions, not automatically enforceable customer receivables. Product GST rate and company compliance registration do not establish actual registration-wise opening tax balances.
- Added scoped read-only opening readiness API and Super Admin review tab; own-company inventory snapshot with exact manual total carrying values, stale snapshot rejection, missing/foreign/ambiguous record blocking, separate source counts for non-own/unresolved branch stock, supplier opening records, purchase dues, delivered payment exceptions and GST evidence requirement. No stock quantities, invoice status, tax ledger or journal changes.
- Operational cutover freeze, inventory cost lots/valuation, invoice-wise AR/AP and GST registration tax subledgers must be integrated and tested before authorizing control-account opening postings. Existing generic posting guard unchanged.
- Scratch: 30 backend unit and 10 frontend tests passed; integration test and browser/build verification remain pending on the actual Windows checkout. No Git push, deployment or live financial changes.
