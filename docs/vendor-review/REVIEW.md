# Vendor & Partners | Local review

Base main ac48413. The original Desktop checkout was clean at ee64f8e. No deployment, remote push, migration or live database write.

## Architecture and changes

The existing Organization groups Branch outlets. PARTNER branches stay separate from OWN and FRANCHISE. Existing OrganizationMember permissions, store assignments, admin authentication, vendor requests, ledger, payment records and terms history remain in use. Add more outlets by selecting an existing organization and assigning an existing admin after approval. The existing store admin setup handles account activation and authenticator enrollment. There is no separate vendor login or email invitation service.

The sidebar groups overview, directory, add, approval queue, document verification, details, commission, settlements, suspensions and activity. Related views reuse a filtered directory and vendor drawer. The four-step wizard includes business and contact details, location, files, commercial terms and schedule. Other allows a custom business label. General stores retain GENERAL on the branch and map to OTHER on Organization. Hours use IST.

## API and permissions

Existing /api/store-admins/partner POST saves a draft. Legacy calls without terms create a non-orderable draft. Under /api/vendor-desk the following routes apply.

| Method and path | Authority |
|---|---|
| GET /network | Super Admin or scoped VENDOR_VIEW. Request-only scope can be empty |
| POST /applications | VENDOR_CREATE on managing store, or existing franchise MANAGE_VENDORS request right |
| POST /applications/:id/reject and PUT /network/:id | Super Admin |
| GET /profile/:id | VENDOR_VIEW for assigned outlet or its managing branch |
| POST /profile/:id with HOURS or STATUS | VENDOR_UPDATE for hours and submitting a draft, VENDOR_REJECT, VENDOR_SUSPEND or VENDOR_REACTIVATE for applicable supervisory transitions |
| POST /profile/:id with VERIFY or DOWNLOAD | Supervisory VENDOR_DOCUMENT_VERIFY and view. Same verification right starts review |
| POST /profile/:id with PROFILE | Super Admin on Draft, Inactive or Suspended |
| GET / and GET /:id | Super Admin directory and scoped VENDOR_SETTLEMENT_VIEW statements with legacy account read access |
| PUT /:id | Supervisory VENDOR_COMMISSION_MANAGE |
| POST /:id/transfers | Supervisory VENDOR_SETTLEMENT_APPROVE for recording external payments. No bank transfer is initiated |

Super Admin has all rights. Final approval, first activation, inactive restoration and permission administration are reserved to Super Admin. Grant scoped rights in the existing employee permission editor. Include view for the profile and settlement view for payment review. A partner cannot verify its own documents, approve itself or change its own commission. Existing store permissions govern catalog, inventory, orders and reports. A dedicated vendor offers and sales portal has not been added.

Draft → Pending Verification → Under Review → Approved → Active. Rejected applications can return to draft. Suspended and inactive outlets stop accepting new orders. Both marketplace and order pricing check eligibility. Existing fulfillment routes remain intact. Legacy partners with no status keep prior availability.

## Data and security

Branch adds optional status, code, fingerprint, revision, encrypted private profile, expiry, schedule and fixed fee. Sparse unique indexes cover new codes and registration fingerprints. Check index creation and legacy code collisions before rollout. Vendor history records actor, outlet, organization, action and time. Percentage or fixed per-order fees apply to discounted items and retain existing order snapshots. Bank numbers return only the last four digits. Documents are private encrypted data, accessed through authorized actions. Configure a stable dedicated VENDOR_DATA_KEY of at least 32 characters before first use. Otherwise the key derives from JWT_SECRET. Changing the source key without re-encryption loses access. Back up the key separately.

## Verification and limits

Baseline frontend 73 passed and Vite built. Backend 692 of 694 passed. Health load script needed a local server and legacy partner creation failed. With the local health server and compatibility fix 694 of 694 passed on isolated databases. Focused suite 17 passed. Frontend 73 passed and production build succeeded. Chrome with synthetic API responses showed no console errors on directory and wizard navigation at 1440 and 390 px. No horizontal page overflow. Screenshots are fixtures, not live data.

After those runs delegated finance UI and account assignment guards changed. Automatic review stopped final combined rechecks over a Visual Studio telemetry connection. Final isolated vendor tests passed 2 of 2 including General Store registration, duplicate detection, role changes, scope, verification, activation and transaction history. Repeat the complete suite in a telemetry-disabled environment before release. No real OTP, production API, live Atlas, third-party payment, physical phone or full end-to-end role checks. Verify existing staff access across products, offers, reports and orders separately before issuing partner credentials.

Directory pagination is client-side. Activity shows the latest 100 entries. Add server pagination for large networks. Plan file malware scanning, managed key rotation and a review of legacy account permissions before handling real documents. No global map, deployment or authentication configuration changes.

## File inventory

New source files

- backend/config/vendorAvailability.js
- backend/services/vendorProfile.js
- src/admin/pages/VendorProfile.jsx

Changed source files grouped by directory

- backend/config — commerce.js, marketplace.js, organizationPermissions.js
- backend/models — Branch.js, OrganizationMember.js
- backend/routes — branches.js, storeAdmins.js, vendorDesk.js
- backend/services — franchiseVendors.js, vendorLedger.js
- backend/tests — vendorDesk.test.js
- src/admin — routes.mjs, components/Icon.jsx, pages/Admin.jsx, pages/VendorDesk.jsx, pages/VendorNetwork.jsx, utils/employeePermissions.mjs, utils/vendorTypes.mjs
- src/styles/admin — VendorDesk.css

Review evidence in docs/vendor-review includes this REVIEW.md and [desktop](vendor-desktop.png), [mobile](vendor-mobile.png), [desktop form](form-desktop.png), [mobile form](form-mobile.png).

## Rollback

Disable marketplace ordering for all unapproved or closed outlets first. Older checkout code does not recognize new statuses. Preserve private keys, snapshots and all records. Run git revert on the vendor review commit only, then repeat checkout and authorization tests. No collection or index deletion is required.
