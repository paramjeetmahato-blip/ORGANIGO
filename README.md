<div align="center">

# ORGANIGO

### Freshness • Trust • Convenience

**Eat Healthy. Live Fresh.**

![Status](https://img.shields.io/badge/STATUS-ACTIVE_DEVELOPMENT-16823B?style=for-the-badge)
![Version](https://img.shields.io/badge/VERSION-MVP_1.0-F58A1F?style=for-the-badge)
![Platform](https://img.shields.io/badge/PLATFORM-HYBRID_COMMERCE-0D5F2B?style=for-the-badge)
![Location](https://img.shields.io/badge/INDIA-JHARKHAND-FF9933?style=for-the-badge)

**Fresh Grocery Commerce & Multi-Store Management Platform**

Chaibasa • West Singhbhum • Jharkhand • India

[Explore Website](https://organigo-testing.vercel.app/)
·
[Admin Portal](https://organigo-testing.vercel.app/admin-login)

</div>

---

## 01. About ORGANIGO

ORGANIGO is a modern grocery commerce platform designed to connect customers, local farmers, grocery stores, franchise operators and delivery partners through a unified digital ecosystem.

The platform combines fresh grocery retail, inventory management, delivery operations and multi-store business management.

Our mission is to make fresh, healthy and affordable groceries accessible through a convenient and trustworthy shopping experience.

> Project Status: Active Development and MVP Testing.
> This platform is not yet certified as production-ready.

---

## 02. Our Vision

- Deliver fresh and quality groceries.
- Support local farmers and suppliers.
- Build a reliable local delivery network.
- Provide transparent pricing and inventory.
- Enable independent store operations.
- Build a scalable multi-city commerce ecosystem.
- Support franchise and partner businesses.

---

## 03. Technology Stack

<div align="center">

![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![CSS](https://img.shields.io/badge/CSS-1572B6?style=for-the-badge&logo=css3&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?style=for-the-badge&logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248?style=for-the-badge&logo=mongodb&logoColor=white)
![Leaflet](https://img.shields.io/badge/Leaflet-199900?style=for-the-badge&logo=leaflet&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)
![Render](https://img.shields.io/badge/Render-46E3B7?style=for-the-badge&logo=render&logoColor=black)
![GitHub](https://img.shields.io/badge/GitHub-181717?style=for-the-badge&logo=github&logoColor=white)

</div>

| Layer | Technology |
|---|---|
| Frontend | React, Vite, JavaScript |
| Routing | React Router |
| Backend | Node.js, Express.js |
| Database | MongoDB Atlas |
| Database ODM | Mongoose |
| Authentication | JWT, Password, OTP |
| Maps | Leaflet, OpenStreetMap, CARTO |
| Geolocation | Browser Geolocation API |
| Frontend Hosting | Vercel |
| Backend Hosting | Render |
| Version Control | Git and GitHub |

---

## 04. Platform Ecosystem

```mermaid
flowchart TD
    A[ORGANIGO Platform] --> B[Customer Website]
    A --> C[Super Admin]
    A --> D[Store Admin]
    A --> E[Rider Portal]
    A --> F[Customer Mobile App - Planned]
    A --> G[Rider Mobile App - Planned]

    C --> H[Organization Management]
    D --> I[Inventory and Orders]
    E --> J[Delivery Operations]
    B --> K[Shopping and Checkout]

    style A fill:#16823B,color:#fff
    style B fill:#EAF7ED,color:#26352A
    style C fill:#FFF1E2,color:#26352A
    style D fill:#FFF1E2,color:#26352A
    style E fill:#EAF7ED,color:#26352A
```

---

## 05. Website & Application Showcase

### Current Website Screenshots

Actual screenshots will be added after verification.

| Interface | Desktop | Mobile |
|---|---|---|
| Landing Page | Pending | Pending |
| Customer Homepage | Pending | Pending |
| Login and Signup | Pending | Pending |
| Product Details | Pending | Pending |
| Customer Account | Pending | Pending |
| Shopping Cart | Pending | Pending |
| Checkout | Pending | Pending |
| Order Tracking | Pending | Pending |
| Super Admin | Pending | Pending |
| Store Admin | Pending | Pending |
| Rider Portal | Pending | Pending |

<!--
Enable the following image references after uploading actual screenshots.

### Desktop Homepage
![Desktop Homepage](docs/screenshots/desktop-home.png)

### Mobile Shopping Experience
![Mobile Homepage](docs/screenshots/mobile-home.png)

### Customer Account
![Customer Account](docs/screenshots/customer-account.png)

### Shopping Cart and Checkout
![Checkout](docs/screenshots/checkout.png)

### Super Admin Dashboard
![Super Admin](docs/screenshots/super-admin.png)

### Store Admin Dashboard
![Store Admin](docs/screenshots/store-admin.png)

### Rider Portal
![Rider Portal](docs/screenshots/rider-dashboard.png)
-->

### Future UI Design Concepts

The following design concepts are planned visual directions,
not screenshots of implemented features.

<!--
### Future Customer Website
![Website Concept](docs/concepts/future-website.png)

### Customer Mobile Application
![Customer App Concept](docs/concepts/customer-app.png)

### Advanced Admin Dashboard
![Admin Concept](docs/concepts/admin-dashboard.png)

### Rider Mobile Application
![Rider App Concept](docs/concepts/rider-app.png)
-->

---

## 06. Business Model

ORGANIGO follows a planned Hybrid SaaS + Marketplace model.

```mermaid
flowchart TD
    A[ORGANIGO] --> B[Own Stores]
    A --> C[Franchise Stores]
    A --> D[Partner Stores]

    B --> E[Branch Inventory]
    C --> F[Independent Store Dashboard]
    D --> G[Independent Online Store]

    E --> H[Customer Orders]
    F --> H
    G --> I[Optional Shared Marketplace]
    I --> H

    H --> J[Delivery Network]

    style A fill:#16823B,color:#fff
    style H fill:#F58A1F,color:#fff
```

### Own Store Model

- ORGANIGO-owned branches.
- Centralized brand management.
- Branch-wise stock and pricing.
- Local delivery management.

### Franchise Model — Planned

- Independent branch dashboard.
- Franchise management.
- Centralized operational policies.
- Revenue and settlement reporting.

### Partner Store Model — Planned

- Independent online storefront.
- Organization-level data separation.
- Store-specific inventory.
- Optional marketplace listing.
- Partner onboarding and approval.

---

## 07. Customer Platform

The customer platform is designed to provide:

| Module | Capabilities |
|---|---|
| Authentication | Login, signup, OTP and password |
| Homepage | Categories, offers and product discovery |
| Search | Product search and suggestions |
| Product Details | Images, pricing and variants |
| Shopping Cart | Quantity and cart management |
| Addresses | Saved addresses and map selection |
| Checkout | Address, payment and order placement |
| Payments | COD and planned online UPI |
| My Orders | Order history and cancellation |
| Tracking | Order status and delivery updates |
| Account | Profile and account management |
| Support | Customer assistance |
| Privacy | Account and data protection |

Individual features require end-to-end verification.

---

## 08. Super Admin Platform

The Super Admin is intended to control the overall platform.

- Organization management.
- Branch management.
- Store onboarding.
- User and role management.
- Platform configuration.
- Delivery settings.
- Business analytics.
- Financial reporting.
- Security and audit monitoring.
- Franchise and partner management.

---

## 09. Store Admin Platform

Store administration is designed around daily business operations.

| Module | Purpose |
|---|---|
| Dashboard | Store performance overview |
| Products | Product creation and management |
| Categories | Category and subcategory management |
| Inventory | Branch-wise stock control |
| Purchases | Purchase records |
| Suppliers | Supplier management |
| Orders | Order processing |
| Riders | Delivery assignment |
| Customers | Authorized customer management |
| Finance | Revenue and expense records |
| Reports | Business performance analysis |
| Settings | Store and delivery configuration |

Finance and reporting capabilities require further implementation
and verification.

---

## 10. Rider Platform

The rider platform is designed for assigned delivery operations.

- Secure rider login.
- Assigned order visibility.
- Delivery address access when authorized.
- Delivery navigation.
- Order pickup.
- Delivery status updates.
- Delivery completion.
- Customer data minimization.
- Delivery history.

Riders must not have unrestricted access to customer,
inventory or organization records.

---

## 11. Role-Based Access Control

| Role | Responsibility |
|---|---|
| Owner / Super Admin | Overall platform control |
| General Manager | Business operations |
| Store Manager | Branch management |
| Order Manager | Order processing |
| Inventory Manager | Stock and purchases |
| Accountant | Finance and accounting |
| Customer Support | Customer assistance |
| Rider | Assigned deliveries |
| Customer | Shopping and account management |

All permissions must be validated by the backend.

Frontend visibility alone is not a security control.

---

## 12. System Architecture

```mermaid
flowchart TD
    A[Customer Browser] --> D[React Frontend]
    B[Admin Browser] --> D
    C[Rider Browser] --> D

    D --> E[HTTPS API Requests]
    E --> F[Express Backend]

    F --> G[Authentication]
    G --> H[Role Authorization]
    H --> I[Organization and Branch Validation]
    I --> J[Business Logic]

    J --> K[Product Service]
    J --> L[Inventory Service]
    J --> M[Order Service]
    J --> N[Delivery Service]

    K --> O[(MongoDB Atlas)]
    L --> O
    M --> O
    N --> O

    style D fill:#16823B,color:#fff
    style F fill:#F58A1F,color:#fff
    style O fill:#0D5F2B,color:#fff
```

---

## 13. Database Architecture

Conceptual business relationships:

```mermaid
erDiagram
    ORGANIZATION ||--o{ BRANCH : manages
    ORGANIZATION ||--o{ ORGANIZATION_MEMBER : contains
    BRANCH ||--o{ INVENTORY : maintains
    PRODUCT ||--o{ INVENTORY : stocked_as
    CATEGORY ||--o{ PRODUCT : contains
    USER ||--o{ ORDER : places
    BRANCH ||--o{ ORDER : processes
    BRANCH ||--o{ PURCHASE : records
    SUPPLIER ||--o{ PURCHASE : supplies
    INVENTORY ||--o{ STOCK_MOVEMENT : tracks
    BRANCH ||--o{ DELIVERY_SETTINGS : configures
```

### Core Data Models

- User
- Organization
- OrganizationMember
- Branch
- Product
- Category
- Inventory
- InventoryAlert
- StockMovement
- Purchase
- Supplier
- Order
- DeliverySettings
- SignupOTP

Actual schema relationships must be verified against source code.

---

## 14. Product Management

The product architecture is intended to support:

- Fruits and vegetables.
- Milk and dairy.
- Bakery and bread.
- Fresh-cut products.
- Salads and juices.
- Grocery products.
- Vegetable snacks.
- Retail and wholesale pricing.
- Product variants.
- Normal and premium quality options.
- Special offers.
- Product availability.
- Branch-wise stock.

Product pricing and availability must be validated on the server.

---

## 15. Inventory Management

```mermaid
flowchart LR
    A[Supplier] --> B[Purchase]
    B --> C[Stock Entry]
    C --> D[Branch Inventory]
    D --> E[Customer Order]
    E --> F[Stock Deduction]
    E --> G[Eligible Cancellation]
    G --> H[Stock Restoration]
    D --> I[Damage or Expiry]
    I --> J[Stock Adjustment]
```

### Inventory Controls

- Opening stock.
- Purchase-based stock addition.
- Order-based stock deduction.
- Eligible cancellation restoration.
- Low-stock alerts.
- Damage and expiry records.
- Stock movement history.
- Branch-wise stock isolation.
- Concurrent order validation.

---

## 16. Order Lifecycle

```mermaid
flowchart TD
    A[Customer Places Order] --> B[Server Validation]
    B --> C{Stock and Delivery Available?}
    C -->|No| D[Reject Order]
    C -->|Yes| E[Order Placed]
    E --> F[Confirmed]
    F --> G[Packed]
    G --> H[Rider Assigned]
    H --> I[Out for Delivery]
    I --> J[Delivered]
    E -. Eligible Cancellation .-> K[Cancelled]
    F -. Policy Dependent .-> K

    style J fill:#16823B,color:#fff
    style K fill:#DC2626,color:#fff
```

Order transitions and inventory effects must be enforced
through backend business rules.

---

## 17. Delivery & Location System

| Configuration | Initial Value |
|---|---|
| Launch City | Chaibasa |
| District | West Singhbhum |
| State | Jharkhand |
| Country | India |
| PIN Code | 833201 |
| Branch Code | CHAIBASA_MAIN |
| Planned Delivery Radius | 10 KM |
| Hub Latitude | 22.5504 |
| Hub Longitude | 85.8025 |

### Location Capabilities

- GPS-based location selection.
- Interactive map picker.
- Draggable map marker.
- Address search.
- Reverse geocoding.
- Saved customer addresses.
- Delivery distance calculation.
- Branch-wise delivery configuration.
- Delivery availability validation.

Delivery eligibility must be checked on the backend.

---

## 18. Payment System

| Payment Method | Status |
|---|---|
| Cash on Delivery | Development and Testing |
| UPI | Planned |
| Debit Card | Future |
| Credit Card | Future |
| Digital Wallet | Future |

Online payment integration must include:

- Server-side payment verification.
- Secure payment webhooks.
- Duplicate payment protection.
- Refund management.
- Payment reconciliation.
- Transaction history.

---

## 19. API Architecture

| API Area | Purpose |
|---|---|
| `/api/auth` | Authentication |
| `/api/products` | Product management |
| `/api/categories` | Category management |
| `/api/addresses` | Customer addresses |
| `/api/customer` | Customer profile |
| `/api/orders` | Order management |
| `/api/inventory` | Inventory operations |
| `/api/organizations` | Organization management |
| `/api/branches` | Branch management |
| `/api/delivery-settings` | Delivery configuration |

These are representative API areas.
Verify exact route paths and middleware in the backend.

### Address API

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/addresses` | List addresses |
| POST | `/api/addresses` | Create address |
| PUT | `/api/addresses/:id` | Update address |
| DELETE | `/api/addresses/:id` | Delete address |
| PATCH | `/api/addresses/:id/default` | Set default |
| PATCH | `/api/addresses/:id/select` | Select address |

---

## 20. Repository Structure

```text
ORGANIGO/
│
├── backend/
│   ├── models/
│   ├── routes/
│   ├── middleware/
│   ├── utils/
│   ├── server.js
│   └── package.json
│
├── src/
│   ├── components/
│   ├── context/
│   ├── layouts/
│   ├── pages/
│   ├── services/
│   ├── styles/
│   └── utils/
│
├── public/
│
├── docs/                     # Planned documentation assets
│   ├── screenshots/
│   └── concepts/
│
├── package.json
├── vite.config.js
├── index.html
└── README.md
```

This is a representative structure.
The actual repository is the source of truth.

---

## 21. Local Development Setup

### Prerequisites

- Node.js
- npm
- Git
- MongoDB Atlas
- Visual Studio Code

### Clone Repository

```bash
git clone https://github.com/paramjeetmahato-blip/ORGANIGO.git
cd ORGANIGO
```

### Install Frontend Dependencies

```bash
npm install
```

### Install Backend Dependencies

```bash
cd backend
npm install
```

### Configure Environment

Create a backend `.env` file using the environment variable
names required by the current backend configuration.

Example:

```env
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_secure_random_secret
PORT=5000
NODE_ENV=development
```

Never publish real credentials.

### Start Backend

```bash
cd backend
npm run dev
```

### Start Frontend

Open another terminal in the project root.

```bash
npm run dev
```

| Service | Development Port |
|---|---|
| Frontend | 5173 |
| Backend | 5000 |

### Production Build

```bash
npm run build
```

---

## 22. Deployment Architecture

```mermaid
flowchart LR
    A[Developer] --> B[GitHub Main Branch]
    B --> C[Vercel Frontend]
    B --> D[Render Backend]
    C --> D
    D --> E[(MongoDB Atlas)]
    F[Customer] --> C

    style C fill:#181717,color:#fff
    style D fill:#46E3B7,color:#000
    style E fill:#16823B,color:#fff
```

### Testing Environment

| Service | Provider |
|---|---|
| Frontend | Vercel |
| Backend | Render |
| Database | MongoDB Atlas |
| Source Control | GitHub |
| Deployment Branch | main |

[Customer Testing Website](https://organigo-testing.vercel.app/)

[Admin Testing Portal](https://organigo-testing.vercel.app/admin-login)

> Testing environments must not be treated as production
> environments. Do not use real customer data until security
> and production readiness checks are complete.

---

## 23. Security Architecture

Security is a core requirement of ORGANIGO.

```mermaid
flowchart TD
    A[Incoming Request] --> B[HTTPS]
    B --> C[Rate Limiting]
    C --> D[Authentication]
    D --> E[Role Authorization]
    E --> F[Organization Validation]
    F --> G[Branch Validation]
    G --> H[Input Validation]
    H --> I[Authorized Database Operation]
```

### Security Requirements

- JWT-based authentication.
- Secure password hashing.
- OTP rate limiting.
- Backend role authorization.
- Organization-level data isolation.
- Branch-level access validation.
- Customer data protection.
- Rider privacy controls.
- Server-side price validation.
- Server-side stock validation.
- Secure environment variables.
- Restricted CORS configuration.
- HTTPS communication.
- Database access restrictions.
- Secure payment verification.
- Database backups.
- Audit logging.
- Dependency vulnerability monitoring.

### Production Security Checklist

- [ ] Disable developer OTP mode.
- [ ] Rotate testing credentials.
- [ ] Restrict production CORS.
- [ ] Verify role-based permissions.
- [ ] Verify organization and branch isolation.
- [ ] Validate rider data privacy.
- [ ] Complete API security testing.
- [ ] Configure production backups.
- [ ] Configure error monitoring.
- [ ] Review payment security.
- [ ] Complete production security audit.

---

## 24. Development Status

| Module | Status |
|---|---|
| React Frontend | Implemented |
| Express Backend | Implemented |
| MongoDB Models | Implemented |
| Customer Authentication | Testing |
| Homepage | Continuous Improvement |
| Customer Account | Continuous Improvement |
| Address Management | Testing |
| Map and GPS | Testing |
| Product Management | Testing |
| Inventory Management | Testing |
| Cart and Checkout | Testing |
| COD Payment | Testing |
| Super Admin | Development and Testing |
| Store Admin | Development and Testing |
| Rider Portal | Development and Testing |
| Online Payments | Planned |
| Customer Mobile App | Planned |
| Rider Mobile App | Planned |
| Franchise System | Planned |
| Shared Marketplace | Planned |
| Production Launch | Pending |

Status is based on development documentation and must be
verified against the latest source code and deployment.

---

## 25. Current Development Priorities

### Priority 1 — Customer Experience

- Improve homepage and landing page.
- Improve mobile and desktop responsiveness.
- Refine customer account design.
- Optimize address loading.
- Improve product search.
- Validate checkout and order tracking.

### Priority 2 — Store Operations

- Validate product visibility.
- Improve inventory management.
- Validate branch-level pricing.
- Improve order management.
- Verify rider assignment.

### Priority 3 — Security

- Complete role-based access testing.
- Improve rider privacy.
- Remove insecure testing configurations before launch.
- Verify organization isolation.

### Priority 4 — Performance

- Route-level code splitting.
- Optimize JavaScript bundle size.
- Optimize product images.
- Reduce unnecessary API requests.
- Optimize database queries.
- Debounce geocoding requests.

---

## 26. Launch Roadmap

```mermaid
gantt
    title ORGANIGO Proposed Launch Roadmap
    dateFormat YYYY-MM-DD
    axisFormat %d %b

    section Week 1
    Customer UI Improvements       :a1, 2026-12-19, 7d

    section Week 2
    Admin and Inventory Testing    :a2, after a1, 7d

    section Week 3
    Rider and Security Testing      :a3, after a2, 7d

    section Week 4
    Production Preparation         :a4, after a3, 7d
```

This is an illustrative 28-day development schedule,
not a guaranteed launch date.

### Phase 1 — Chaibasa MVP

- Launch with approximately 30–50 selected products.
- Stabilize customer website.
- Validate store administration.
- Validate delivery operations.
- Complete security testing.

### Phase 2 — Operational Growth

- Improve business analytics.
- Strengthen supplier management.
- Improve accounting and reporting.
- Develop mobile applications.

### Phase 3 — Multi-Branch Expansion

- Add additional branches.
- Centralize business monitoring.
- Improve branch-wise inventory.
- Strengthen delivery operations.

### Phase 4 — Franchise & Marketplace

- Franchise onboarding.
- Partner store onboarding.
- Independent storefronts.
- Marketplace integration.
- Settlement management.

---

## 27. Brand Identity

### Brand Name

**ORGANIGO**

### Brand Message

**Freshness • Trust • Convenience**

### Tagline

**Eat Healthy. Live Fresh.**

### Brand Color Palette

| Color | HEX | Usage |
|---|---|---|
| ORGANIGO Green | `#16823B` | Primary branding |
| Dark Green | `#0D5F2B` | Premium accents |
| Light Green | `#EAF7ED` | Backgrounds |
| Orange | `#F58A1F` | Offers and actions |
| Light Orange | `#FFF1E2` | Highlights |
| White | `#FFFFFF` | Clean surfaces |
| Dark Neutral | `#26352A` | Typography |
| Border | `#E2EDE4` | Dividers |

### Design Principles

- Clean and minimal interfaces.
- Mobile-first shopping experience.
- Premium grocery photography.
- Consistent typography.
- Accessible color contrast.
- Responsive desktop layouts.
- Fast and intuitive navigation.
- Consistent customer and admin experiences.

---

## 28. Development Guidelines

- Inspect existing code before modifying files.
- Preserve working functionality.
- Back up important data before destructive changes.
- Remove duplicate code only after reference verification.
- Keep changes focused and maintainable.
- Verify mobile and desktop layouts.
- Run production builds after frontend changes.
- Test backend APIs after server changes.
- Never commit environment secrets.
- Document important architectural decisions.
- Review changes before pushing to main.
- Keep security requirements integrated throughout development.

---

## 29. Release Checklist

- [ ] Customer registration and login.
- [ ] Product and category visibility.
- [ ] Product pricing validation.
- [ ] Cart functionality.
- [ ] Address creation and selection.
- [ ] GPS and map functionality.
- [ ] Checkout and COD.
- [ ] Order creation.
- [ ] Inventory deduction.
- [ ] Cancellation and stock restoration.
- [ ] Admin authorization.
- [ ] Rider assignment.
- [ ] Rider privacy protection.
- [ ] Delivery radius validation.
- [ ] Mobile responsiveness.
- [ ] Desktop responsiveness.
- [ ] Production build.
- [ ] Database backup.
- [ ] Security review.
- [ ] Actual website screenshots.
- [ ] Future UI concept images.
- [ ] Production launch approval.

---

## 30. Project Disclaimer

ORGANIGO is currently under active development.

This documentation describes implemented components,
development work and future architectural goals.

Planned features must not be represented as completed
or production-ready until implementation and testing
have been verified.

---

<div align="center">

# ORGANIGO

### Building the Future of Local Grocery Commerce

**Freshness • Trust • Convenience**

**Eat Healthy. Live Fresh.**

Made for India 🇮🇳

Starting from Chaibasa, Jharkhand.

![Development](https://img.shields.io/badge/Development-Active-16823B?style=for-the-badge)
![Mission](https://img.shields.io/badge/Mission-Fresh%20For%20Everyone-F58A1F?style=for-the-badge)

**ORGANIGO — From Local Stores to a Connected Commerce Ecosystem.**

</div>
