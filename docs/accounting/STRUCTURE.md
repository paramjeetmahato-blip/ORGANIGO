# Accounting module layout

Accounting-only backend code: backend/modules/accounting/{config,models,routes,services,tests}.
Finance UI: src/admin/features/finance/{pages,components,utils,styles,tests}.
Shared user/auth/company/security utilities stay in shared locations.
Local launcher files, if present, move to backend/local-testing; they must not be committed.

## Verification (run in repository root)

`npm --prefix backend test` discovers both existing and relocated suites. Explicit old backend test paths remain accepted.

`node --test src/admin/features/finance/tests/*.test.mjs`

`npm run build:super-admin`

`npm run build`

No API URL, MongoDB model name or financial calculation was changed. Full regression and browser verification are required before marking the migration complete.

## Moved files

- `backend/models/FinanceAccount.js` → `backend/modules/accounting/models/FinanceAccount.js`
- `backend/models/FinanceJournal.js` → `backend/modules/accounting/models/FinanceJournal.js`
- `backend/config/chartOfAccounts.js` → `backend/modules/accounting/config/chartOfAccounts.js`
- `backend/routes/companyFinance.js` → `backend/modules/accounting/routes/companyFinance.js`
- `backend/routes/finance.js` → `backend/modules/accounting/routes/finance.js`
- `backend/services/financeBooks.js` → `backend/modules/accounting/services/financeBooks.js`
- `backend/services/financeJournal.js` → `backend/modules/accounting/services/financeJournal.js`
- `backend/services/financeLedgers.js` → `backend/modules/accounting/services/financeLedgers.js`
- `backend/services/financeReference.js` → `backend/modules/accounting/services/financeReference.js`
- `backend/services/financeStatements.js` → `backend/modules/accounting/services/financeStatements.js`
- `backend/services/financeVoucher.js` → `backend/modules/accounting/services/financeVoucher.js`
- `backend/tests/companyFinance.test.js` → `backend/modules/accounting/tests/companyFinance.test.js`
- `backend/tests/financeJournal.test.js` → `backend/modules/accounting/tests/financeJournal.test.js`
- `backend/tests/financeIsolationApi.test.js` → `backend/modules/accounting/tests/financeIsolationApi.test.js`
- `backend/tests/financeVoucher.test.js` → `backend/modules/accounting/tests/financeVoucher.test.js`
- `backend/tests/financeLedgersUnit.test.js` → `backend/modules/accounting/tests/financeLedgersUnit.test.js`
- `backend/tests/financeStatementsUnit.test.js` → `backend/modules/accounting/tests/financeStatementsUnit.test.js`
- `src/admin/pages/CompanyBooks.jsx` → `src/admin/features/finance/pages/CompanyBooks.jsx`
- `src/admin/pages/VoucherRegister.jsx` → `src/admin/features/finance/pages/VoucherRegister.jsx`
- `src/admin/pages/FinancialBooks.jsx` → `src/admin/features/finance/pages/FinancialBooks.jsx`
- `src/admin/pages/FinancialStatements.jsx` → `src/admin/features/finance/pages/FinancialStatements.jsx`
- `src/admin/pages/CustomLedgerForm.jsx` → `src/admin/features/finance/pages/CustomLedgerForm.jsx`
- `src/admin/pages/BalanceSheet.jsx` → `src/admin/features/finance/pages/BalanceSheet.jsx`
- `src/admin/pages/FinanceCentre.jsx` → `src/admin/features/finance/pages/FinanceCentre.jsx`
- `src/styles/admin/FinanceCentre.css` → `src/admin/features/finance/styles/FinanceCentre.css`
- `src/styles/admin/CompanyBooks.css` → `src/admin/features/finance/styles/CompanyBooks.css`
- `src/styles/admin/FinancialBooks.css` → `src/admin/features/finance/styles/FinancialBooks.css`
- `src/styles/admin/VoucherRegister.css` → `src/admin/features/finance/styles/VoucherRegister.css`
- `tests/financeRecoveryStorage.test.mjs` → `src/admin/features/finance/tests/financeRecoveryStorage.test.mjs`
- `tests/financeStatementExports.test.mjs` → `src/admin/features/finance/tests/financeStatementExports.test.mjs`
- `docs/ACCOUNTING-IMPLEMENTATION-CHECKLIST.md` → `docs/accounting/ACCOUNTING-IMPLEMENTATION-CHECKLIST.md`
- `docs/ACCOUNTING-PHASE2-LEDGERS.md` → `docs/accounting/ACCOUNTING-PHASE2-LEDGERS.md`
