ORGANIGO
Freshness • Trust • Convenience
Eat Healthy. Live Fresh.

ORGANIGO is a fresh-grocery commerce platform under development,
starting with Chaibasa, West Singhbhum, Jharkhand, India. The goal
is to make fresh groceries easier to discover, order, manage, and
deliver while building a platform that can later support multiple
branches, franchise operators, and partner stores.
Project status: Active development / MVP preparation. This README
documents the architecture and decisions established so far. Features
described as planned or in progress should not be treated as
production-ready until tested.

Table of contents
1. Project vision
2. Business model
3. Launch scope
4. Platform capabilities
5. User roles and permissions
6. Technology stack
7. Architecture overview
8. Repository structure
9. Backend domains and API areas
10. Customer address and map
    system
11. Product and inventory model
12. Order and delivery workflow
13. Payments
14. Local development setup
15. Environment configuration
16. Build and verification
17. Security and data protection
18. Current development status
19. Known issues and next
    priorities
20. Development guidelines
21. Future roadmap
22. Brand guidelines
1. Project vision
ORGANIGO is intended to provide a convenient online grocery experience
for customers and a centralized operating system for the business.

The platform is being designed around these principles:
- Freshness: Focus on fresh fruits, vegetables, and everyday
  grocery products.
- Trust: Accurate product information, transparent pricing,
  reliable order handling, and clear delivery communication.
- Convenience: Simple browsing, address selection, checkout, and
  order tracking.
- Local operations: Branch-wise stock, delivery settings, and
  operational control.
- Scalability: A structure that can grow from one launch branch to
  multiple branches and partner businesses.
The initial launch is focused on Chaibasa. Expansion to other cities is
a future objective, not a claim that those locations are currently
operational.
2. Business model
The selected long-term model is a hybrid SaaS + marketplace
approach:
Own branches
ORGANIGO can operate its own branches under centralized brand and
administrative control.
Franchise locations
A franchise location may operate its own branch dashboard and online
store under ORGANIGO's wider platform rules.
Partner stores
External shops, malls, or businesses may eventually have their own
isolated store dashboard and standalone online store. Approved products
may optionally be listed on a shared ORGANIGO marketplace.
Intended separation of data
The platform design calls for organization-level data separation and
branch-wise operations:
- Organization-level ownership and administration
- Branch-level inventory and delivery configuration
- Local product availability and pricing within platform policies
- Store-specific order and finance visibility
- Shared marketplace visibility only when enabled and approved
Current configuration decision: The platform is designed as
HYBRID. During the current organization setup, marketplace listing is
disabled (marketplaceEnabled: false) and the online store is enabled
(onlineStoreEnabled: true). Verify the live database configuration
before relying on these values.
3. Launch scope
Initial operating location
  Item                      Initial value
  Brand                     ORGANIGO
Launch city               Chaibasa
District                  West Singhbhum
State                     Jharkhand
Country                   India
Branch code               CHAIBASA_MAIN
Branch name               ORGANIGO Chaibasa
PIN code                  833201
Delivery hub latitude     22.5504
Delivery hub longitude    85.8025
Planned delivery radius   10 km

These coordinates identify the configured delivery hub, not every
customer's address. Confirm the actual operating address and service
boundary before launch.
Initial product range
The MVP is intended to begin with approximately 30--50 fast-moving
products, with expansion after operational testing.

Initial categories and product groups include:
- Fruits
- Vegetables
- Juice prepared by the shop
- Milk and dairy
- Bakery and bread
- Vegetable snacks
Fruits and vegetables have equal priority. Normal and Premium quality
options should be offered only where there is a genuine, explainable
product difference.
Sourcing approach
Planned sourcing channels:
- Wholesale mandi
- Local farmers
The sourcing, supplier, purchase, and stock processes must be tested
before real commercial use.
4. Platform capabilities
The following describes the intended platform scope. Availability in the
current application may vary by page and API implementation.
Customer experience
- Customer registration and login
- Product and category browsing
- Product detail pages
- Cart management
- Checkout
- Saved delivery addresses
- GPS-based location selection
- Map-based pin placement
- Address search and reverse geocoding
- Online UPI and Cash on Delivery options
- My Orders and order tracking
- Customer account/profile
- Customer support experience
Store and administration
- Organization and branch management
- Product management
- Category management
- Inventory management
- Purchase and supplier records
- Order management
- Rider assignment
- Delivery settings
- Customer management
- Administrative dashboard
- Finance and reporting capabilities
- Role-based access for operational teams
Delivery operations
The intended delivery workflow supports a store or branch preparing an
order and assigning a rider. A dedicated rider experience is part of the
role plan and should be validated separately before launch.
5. User roles and permissions
The planned role structure is:

  Role                   Intended responsibility
  Owner / Super Admin    Overall platform and organization control
General Manager (GM)   Day-to-day business oversight
Store Manager          Branch operations
Order Manager          Order processing and status updates
Inventory Manager      Stock, purchases, and inventory adjustments
Accountant             Financial records, accounting, tax, and reports
Customer Support       Customer questions and issue handling
Rider                  Assigned deliveries and delivery status
Customer               Shopping, checkout, addresses, and order history

The exact permissions must be enforced on the backend, not only hidden
in the frontend. Confirm each role's route and data access before
production.
6. Technology stack
Frontend
- React
- Vite
- React Router
- CSS
- Browser Fetch API for HTTP requests
- Leaflet for interactive maps
Backend
- Node.js
- Express
- Mongoose
Database
- MongoDB / MongoDB Atlas
Map and location services
The current map implementation uses:
- Leaflet for the interactive map
- CARTO Voyager as the preferred street-map layer
- OpenStreetMap as an alternate street-map layer
- Esri World Imagery as a satellite layer
- Browser Geolocation API for GPS access
- OpenStreetMap Nominatim for address search and reverse geocoding
The current implementation does not require a Google Maps API key or
payment card. Map providers and geocoding services have their own
attribution, rate limits, availability, and usage policies. Review those
requirements before production traffic or commercial-scale usage.
Development environment recorded so far
  Component          Recorded development setup
  Operating system   Windows 10 Pro
Terminal           Git Bash / UCRT64
Node.js            v26.13.0
npm                v11.20.0
Vite               v8.3.6
Express            v5.3
Mongoose           v9.12
Frontend port      5173
Backend port       5000

Versions may change. Check the package manifests and installed versions
before upgrading or debugging.
7. Architecture overview
At a high level, the application is organized as:
Customer browser / mobile browser
             |
             v
       React + Vite
             |
             |  /api requests
             v
       Express backend
             |
             v
       Mongoose models
             |
             v
        MongoDB
The frontend development server is configured to proxy /api requests
to the backend at http://localhost:5000.

This allows frontend code to use same-origin paths such as
/api/addresses during local development instead of hard-coding a
separate backend host in every component.
Multi-organization design
The intended data model uses organization and branch references for
business records where applicable. This is important for keeping one
store's products, inventory, orders, and operational data separate from
another store's data.

Before adding or changing a model, verify:
- Whether it needs organizationId
- Whether it needs branchId
- Whether the user has access to that organization or branch
- Whether database indexes support the expected queries
- Whether the backend validates ownership on every read and write
8. Repository structure
The project has a React/Vite frontend at the repository root and a
separate backend folder.

The following is a representative structure based on files and modules
used during development. It is not a complete generated file tree; use
the repository itself as the source of truth.
organigo/
|
|-- backend/
|   |-- models/
|   |   |-- Branch.js
|   |   |-- Category.js
|   |   |-- DeliverySettings.js
|   |   |-- Inventory.js
|   |   |-- InventoryAlert.js
|   |   |-- Order.js
|   |   |-- Organization.js
|   |   |-- OrganizationMember.js
|   |   |-- Product.js
|   |   |-- Purchase.js
|   |   |-- SignupOTP.js
|   |   |-- StockMovement.js
|   |   |-- Supplier.js
|   |   |-- User.js
|   |
|   |-- routes/
|   |   |-- Addresses.js
|   |   |-- Auth.js
|   |   |-- branches.js
|   |   |-- categories.js
|   |   |-- Customer.js
|   |   |-- DeliverySettings.js
|   |   |-- inventory.js
|   |   |-- Order.js
|   |   |-- organizations.js
|   |   |-- products.js
|   |   |-- superAdminOrganizations.js
|   |
|   |-- package.json
|   |-- server entry point and configuration
|
|-- src/
|   |-- components/
|   |   |-- header/
|   |   |   |-- MapPicker.jsx
|   |   |   |-- location and header components
|   |   |-- Header.jsx
|   |   |-- BottomNavigation.jsx
|   |
|   |-- context/
|   |   |-- CartContext.jsx
|   |
|   |-- layouts/
|   |   |-- CustomerLayout.jsx
|   |
|   |-- pages/
|   |   |-- Addresses.jsx
|   |   |-- Account.jsx
|   |   |-- Admin.jsx
|   |   |-- AdminLogin.jsx
|   |   |-- Cart.jsx
|   |   |-- Checkout.jsx
|   |   |-- Home.jsx
|   |   |-- Login.jsx
|   |   |-- MyOrders.jsx
|   |   |-- OrderTracking.jsx
|   |   |-- ProductDetails.jsx
|   |   |-- RiderDashboard.jsx
|   |   |-- Signup.jsx
|   |
|   |-- services/
|   |   |-- api.js
|   |
|   |-- styles/
|   |   |-- Addresses.css
|   |   |-- Header.css
|   |
|   |-- utils/
|       |-- auth.js
|
|-- package.json
|-- vite.config.js
|-- index.html
|-- README.md
Some filenames may have different capitalization or may have been added
since this documentation was written. On Windows, be careful when
changing filename capitalization because Git and deployment environments
may treat case differently.
9. Backend domains and API areas
Backend route modules recorded in the project include:

  Route module                   Domain
  Auth.js                      Authentication
Addresses.js                 Saved customer addresses
Customer.js                  Customer profile
products.js                  Product data and administration
categories.js                Product categories
inventory.js                 Inventory operations
Order.js                     Customer and operational orders
DeliverySettings.js          Delivery configuration
organizations.js             Organization operations
superAdminOrganizations.js   Super-admin organization operations
branches.js                  Branch operations

The backend route files are mounted under /api paths. Check the
backend server entry point for the exact mount paths and middleware.
Address API
The address route is mounted at:
/api/addresses
Operations implemented in the route during development include:
  Method                  Path                                  Purpose
  GET                     /api/addresses                      Retrieve saved
addresses and selected
address information

  POST                    /api/addresses                      Add a saved address

  PUT                     /api/addresses/:addressId           Update an address

  DELETE                  /api/addresses/:addressId           Delete an address

  PATCH                   /api/addresses/:addressId/default   Set the default address
PATCH                   /api/addresses/:addressId/select    Select an address
The route requires authentication. Confirm the current middleware and
response shape in backend/routes/Addresses.js before integrating
another client.
Other frontend API paths used during development
The frontend has used these API paths:
/api/products
/api/products/admin/all
/api/categories/admin/all
/api/customer/profile
/api/delivery-settings
/api/orders
/api/addresses
These paths are a development reference, not a complete API
specification. Check each route before depending on its request body,
response fields, or permissions.
10. Customer address and map system
Relevant frontend files:
src/pages/Addresses.jsx
src/components/header/MapPicker.jsx
src/styles/Addresses.css
Address information
The address form and user address model have included fields such as:
- Label: Home, Work, Hotel, or Other
- Full name
- Phone
- House number
- Area
- Landmark
- City
- State
- PIN code
- Latitude
- Longitude
- Default-address flag
The current backend address route requires core address fields including
full name, phone, house number, area, city, and PIN code. Verify the
current schema and validation before changing the form.
Map interactions
The Leaflet map supports:
- Initial map center based on the supplied coordinates
- Default Chaibasa hub coordinates when a valid location is not
  supplied
- Draggable location marker
- Map click to move the marker
- Coordinate updates
- Road-map layer selection
- Satellite layer selection
- GPS coordinate updates from the address page
Geocoding
The address page uses Nominatim for:
- Searching for a location
- Reverse geocoding selected coordinates into address information
Nominatim is a shared service with a usage policy. Do not send requests
on every keystroke or every marker-drag event. Debounce requests, avoid
unnecessary repeats, handle errors, and review whether a suitable hosted
geocoding provider is needed before scaling.
Mobile and desktop layout decisions
The intended customer layout behaviour is:
- Main customer header visible on mobile customer pages.
- Main customer header visible on desktop customer pages.
- Header hidden on the My Addresses page.
- Header hidden on Account and About pages according to the current
  layout condition.
- Bottom navigation is controlled separately by the customer layout.
Always test mobile and desktop after changing layout CSS or route
conditions.
11. Product and inventory model
Product and inventory development has been designed around branch-level
stock and flexible product pricing.
Product catalogue
The product model has included fields and concepts such as:
- Organization and branch relationships where applicable
- Category and subcategory
- Seller type and seller reference
- Retail, wholesale, or combined selling mode
- Single price, tiered prices, or variants
- Special product flag
- High-demand product flag
- Offer flag
The current ORGANIGO seller type is ORGANIGO, with a null seller
reference for own-store products in the recorded setup.
Pricing
The intended product structure supports:
- Retail price
- Tiered wholesale prices
- Product variants
- Separate pack, box, or crate listings where needed
A single product may support retail and tiered wholesale pricing, while
a separately packaged product can also be listed independently when that
makes the offer clearer.
Inventory collections
The recorded inventory architecture includes:
- Product
- Inventory
- StockMovement
- InventoryAlert
- Purchase
- Supplier
Intended stock operations
- Opening stock entered by an administrator
- Stock deduction after a confirmed order according to the final order
  policy
- Stock restoration on eligible cancellation
- Stock addition from purchase entries
- Damage, expiry, and manual adjustment records
- Supplier purchase quantity, purchase rate, total, and date
- Branch-wise inventory visibility
These operations must be tested for duplicate requests, failed orders,
concurrent orders, and cancellation edge cases before launch. Use
database transactions or other safe consistency controls where supported
by the deployment architecture.
12. Order and delivery workflow
The customer order route is:
/api/orders
The recorded customer order flow includes:
1. Customer submits checkout.
2. Backend validates the customer and address.
3. Backend loads applicable delivery settings.
4. Backend checks product prices and stock on the server.
5. Backend creates the order.
6. Store staff process the order.
7. Admin or authorized staff assign a rider.
8. Rider delivers the order.
9. Order status is updated.
Recorded order statuses include:
Order Placed
Confirmed
Packed
Out for Delivery
Delivered
Cancelled
The exact allowed transitions and stock effects should be enforced on
the backend. Do not trust prices, delivery fees, stock counts, or role
permissions sent by the browser.
Delivery configuration
The current initial branch configuration has been recorded as:
storeCode: CHAIBASA_MAIN
storeName: ORGANIGO Chaibasa
latitude: 22.5504
longitude: 85.8025
deliveryRadius: 10 km
active: true
Treat these as initial development values and verify the database before
production.
13. Payments
The intended initial payment methods are:
- Online UPI
- Cash on Delivery (COD)
Do not mark an online payment as successful based only on a frontend
response. A production payment integration needs server-side
verification, secure webhook handling, idempotency, and reconciliation.

Payment gateway selection and production credentials are not documented
as finalized here.
14. Local development setup
Prerequisites
Install:
- Node.js and npm
- Git
- MongoDB Atlas account or another MongoDB deployment
- A code editor such as Visual Studio Code
Clone the repository
If setting up a new computer:
git clone <YOUR-ORGANIGO-REPOSITORY-URL>
cd ORGANIGO
Replace the placeholder with the actual repository URL. Do not publish
private repository credentials in this README.
Install frontend dependencies
From the repository root:
npm install
Configure the backend
Open the backend directory:
cd backend
npm install
Create or configure the backend environment file using the variable
names expected by the backend source code. At minimum, the backend needs
a valid MongoDB connection string and the authentication/security
configuration used by the application.

Do not guess environment variable names. Inspect the backend
configuration and existing example environment file, if present.
Start the backend
Use the script defined in backend/package.json. For example, if the
project defines a dev script:
npm run dev
Keep the backend terminal running. The recorded backend port is 5000.
Start the frontend
Open a second terminal at the repository root:
npm run dev
The recorded Vite development address is:
https://localhost:5173/
The project has used Vite's basic SSL plugin and a proxy from /api to:
http://localhost:5000
A local development certificate may trigger a browser security warning.
Do not bypass certificate warnings on unfamiliar public websites. For
local development, verify that the certificate is the one generated by
the local Vite setup.
15. Environment configuration
Environment variable names can change. Inspect the backend source and
package configuration before creating or modifying .env.

Typical configuration categories include:

  Category                    Purpose
  MongoDB connection string   Database connectivity
JWT or session secret       Authentication token security
OTP configuration           Signup/login verification behaviour
Port                        Backend listening port
CORS settings               Allowed frontend origins
Environment mode            Development or production

Never commit real values. Use placeholders in documentation and keep
actual secrets in local environment files or a managed secrets service.

Example placeholder only:
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=replace_with_a_long_random_secret
PORT=5000
The example above is illustrative. Use the exact variable names required
by the current backend code.
16. Build and verification
From the frontend repository root:
npm run build
A successful Vite build ends with a message similar to:
✓ built
The project has previously built successfully. Vite has also displayed a
warning that a JavaScript bundle is larger than 500 kB after
minification. This warning does not by itself mean the build failed.

Before a release, verify:
- Customer signup and login
- Admin authentication and authorization
- Product and category loading
- Cart persistence and quantity changes
- Checkout and server-side price validation
- Address create, edit, select, default, and delete
- GPS permission and manual map pin selection
- Order creation and status updates
- Inventory deduction and restoration
- Branch delivery-radius validation
- Mobile and desktop layout
- Production build and deployed API configuration
17. Security and data protection
Security requirements for development and launch:
- Never commit .env files, passwords, database credentials, JWT
  secrets, OTP secrets, or private tokens.
- Use separate development and production credentials.
- Restrict database network access and database-user permissions.
- Validate all input on the backend.
- Authenticate protected endpoints.
- Authorize organization, branch, and role access on every relevant
  request.
- Never trust prices, totals, stock, delivery eligibility, or payment
  status supplied by the browser.
- Rate-limit sensitive endpoints such as login and OTP requests.
- Use HTTPS in production.
- Configure CORS for known production origins.
- Avoid logging passwords, tokens, OTPs, or sensitive customer data.
- Back up the database before migrations or destructive operations.
- Test error handling and concurrent order scenarios.
18. Current development status
The following reflects the latest development notes recorded for this
project. It is not a substitute for checking the current source code and
running the application.
Implemented or present in the codebase
- React/Vite customer application
- Express/Mongoose backend
- MongoDB data models for organizations, branches, products,
  inventory, orders, users, and related domains
- Customer address API route
- Customer address page
- Leaflet-based map picker
- CARTO Voyager, OpenStreetMap, and Esri satellite layers in the map
  picker
- Customer layout and responsive navigation work
- Vite /api proxy configuration
- Frontend production build completing successfully
In progress or requiring verification
- My Addresses page loading performance
- Address API request timing and browser Network inspection
- Nominatim request frequency and debounce behaviour
- Full end-to-end checkout and order lifecycle testing
- Inventory consistency under order/cancellation scenarios
- Role and branch permission testing
- Rider workflow validation
- Production-ready payment integration
- Production hosting, monitoring, and backups
Known build warning
The Vite build has reported a JavaScript chunk larger than 500 kB after
minification. Consider route-level lazy loading and code splitting after
core customer flows are stable. Do not change build configuration merely
to hide the warning.
19. Known issues and next priorities
Priority 1 --- Diagnose My Addresses loading
The page has displayed Loading addresses... for longer than expected.

The current loading state is cleared after the address-loading request
finishes. The next diagnostic step is:
1. Open the browser Developer Tools.
2. Select Network.
3. Clear the Network log.
4. Remove any text from the Network filter box.
5. Select Fetch/XHR, not JS.
6. Reload the My Addresses page.
7. Find /api/addresses.
8. Record its status code and total request time.
9. If it is pending or fails, inspect backend logs and the request
   response.
Do not assume the map tiles cause this loading state until the API
request has been checked.
Priority 2 --- Reduce unnecessary geocoding calls
The address page calls reverse geocoding after map location changes.
Repeated map clicks or marker dragging can generate unnecessary
requests. A carefully implemented debounce and request cancellation
strategy should be considered without breaking GPS and search selection.
Priority 3 --- Validate the complete address journey
Test:
- Open My Addresses
- Load existing saved addresses
- Add a new address
- Search for a location
- Use current GPS location
- Move the map marker
- Save an address
- Edit an address
- Set default address
- Select an address
- Delete an address
- Confirm checkout uses the selected saved address
Priority 4 --- Validate inventory and orders
Test stock deduction, cancellation restoration, purchases,
damaged/expired stock, and branch isolation using test data before real
customer orders.
Priority 5 --- Production readiness
Complete payment verification, deployment configuration, logging,
monitoring, backups, and security review before public launch.
20. Development guidelines
To keep the project stable:
1. Inspect the existing file before replacing it.
2. Make focused changes rather than unrelated rewrites.
3. Preserve existing data and API contracts unless a migration is
   planned.
4. Back up data before destructive operations.
5. Test one feature at a time.
6. Run npm run build after frontend changes.
7. Check backend logs after API changes.
8. Test both mobile and desktop layouts.
9. Confirm that backend authorization protects every sensitive
   operation.
10. Record new environment variables and setup steps in this README
    without adding secret values.
21. Future roadmap
The following are future goals and should not be interpreted as
completed features.
Phase 1 --- Chaibasa MVP
- Stabilize customer browsing and checkout
- Complete saved address and delivery-location experience
- Validate branch delivery settings
- Complete inventory and order lifecycle testing
- Launch with a focused range of fast-moving products
- Establish reliable sourcing and delivery operations
Phase 2 --- Operational growth
- Improve admin dashboards and reports
- Strengthen supplier and purchase workflows
- Add and validate rider workflows
- Improve customer support tools
- Add operational monitoring and performance improvements
Phase 3 --- Multi-branch expansion
- Add more ORGANIGO branches
- Strengthen organization and branch permissions
- Support local stock and branch-specific delivery settings
- Improve centralized finance and reporting
Phase 4 --- Franchise and partner marketplace
- Enable approved franchise and partner stores
- Provide isolated store dashboards and online storefronts
- Introduce controlled shared marketplace listings
- Add partner onboarding, approval, and settlement workflows
22. Brand guidelines
Brand identity
ORGANIGO

Primary message:

Freshness • Trust • Convenience

Supporting line:

Eat Healthy. Live Fresh.
Colour direction
The preferred brand combination is green and orange.

Suggested starting palette:

  Usage                     Colour                  Hex
  Primary green             ORGANIGO Green          #16823B
Dark green                ORGANIGO Dark Green     #0D5F2B
Light green background    ORGANIGO Light Green    #EAF7ED
Accent orange             ORGANIGO Orange         #F58A1F
Light orange background   ORGANIGO Light Orange   #FFF1E2
White                     White                   #FFFFFF
Main text                 Dark neutral            #26352A
Borders                   Light green-grey        #E2EDE4

Use green for primary brand elements and orange for secondary emphasis,
offers, and selected call-to-action accents. Maintain readable contrast
and consistent use across customer, admin, and mobile interfaces.
Project disclaimer
This README describes the current project direction and development
notes. It is not a guarantee that every listed feature is complete,
tested, or deployed. Confirm implementation in the source code, backend
routes, database, and live environment before making business or
operational decisions.
ORGANIGO --- Freshness • Trust • Convenience
Eat Healthy. Live Fresh.
