# LANE4 E-Commerce — Full-Stack Platform

> **High-Performance Swimwear & Competitive Aquatics E-Commerce Solution**  
> Built with vanilla HTML5, CSS3, and JavaScript on the storefront and admin portal, powered by a modular **Node.js + Express** backend, **Firebase Admin SDK** (Authentication & Cloud Firestore), **Cloudinary** media management, **Resend / SMTP** transactional emails, **GST tax invoicing**, and an **Indian UPI QR manual payment verification engine**.

---

## 1. Architecture & Design Principles

1. **Pixel-Perfect Storefront Preservation**: The storefront visual design, layouts, typography, responsive styling, and policy pages remain intact on a lightweight vanilla HTML5/CSS3/JS architecture hosted cleanly on Vercel.
2. **Modular Express Architecture**: Clear separation across `routes`, `validators`, `controllers`, `services`, `middleware`, `utils`, and domain `constants`.
3. **Financial Precision (Paise Standard)**: All monetary calculations (catalog prices, variant pricing, coupons, shipping, GST breakdowns) are processed internally as integer paise (`₹1.00 = 100 paise`) to prevent floating-point rounding errors.
4. **Hardened Auth & Session Security**: Salted `scrypt` password hashing (with transparent constant-time verification and upgrade from legacy hashes), fail-closed production JWT/order-access secret checks (`ADMIN_JWT_SECRET`, `CUSTOMER_JWT_SECRET`, `ORDER_ACCESS_SECRET`) with secret rotation support, explicit CORS allowlists, Helmet CSP headers, and per-order HMAC `orderAccessToken` ownership enforcement.
5. **Offline & Test-Ready**: Built-in `memoryFirestore` and `memoryAuth` adapters (`NODE_ENV=test` or `USE_MEMORY_FIRESTORE=true`) allow the server and Jest test suite to run locally without touching live Firebase/Firestore credentials.
6. **Role-Based Access Control (RBAC)**: Granular staff permissions across `super_admin`, `admin`, `order_manager`, `product_manager`, and `inventory_manager` roles verified via signed JWTs and `adminUsers` Firestore state.

---

## 2. Directory Structure

```text
lane4/
├── README.md                      # Authoritative project documentation
├── package.json                   # Root build/start/test scripts
├── vercel.json                    # Vercel rewrites (/api/* -> Render), clean URLs & CSP headers
├── .vercelignore                  # Excludes backend, rules, tests, env & internal docs from static hosting
├── render.yaml                    # Render web service blueprint (rootDir: backend)
├── api/
│   └── index.js                   # Vercel serverless Express entrypoint wrapper
│
├── firebase.json                  # Firebase project & emulator settings
├── firestore.indexes.json         # Firestore composite index definitions
├── firestore.rules                # Production security rules for Cloud Firestore
│
├── index.htm                      # Storefront homepage
├── shop.html                      # Product catalog & filter UI
├── checkout.html                  # Multi-step checkout, coupon & UPI QR payment UI
├── contact-us.html                # Contact & customer enquiry form
├── about.html                     # Brand story
├── blog.html                      # Articles & training guides
├── faq.html                       # Frequently asked questions
├── gallery.html                   # Swimmer community photo gallery
├── sitemap.html                   # Human-readable storefront sitemap
├── 404.html                       # Custom 404 error page
│
├── product/                       # Product pages & dynamic detail template
├── category/                      # Category pages & dynamic detail template
├── blog/                          # Individual blog articles
├── category-blog/                 # Blog category pages
├── authors/                       # Author profiles
├── utility-pages/                 # Terms, Return & Exchange, Privacy, Cookies, Licenses
├── 6424266ea05809dff501d86e/      # Storefront stylesheets, icons & static media assets
│
├── shared/
│   └── frontend-api-config.js     # Global API base URL config, request wrapper & prewarm hook
│
├── js/                            # Frontend client integration layer
│   ├── lane4-api.js               # Storefront catalog & API helpers
│   ├── lane4-auth.js              # Customer auth modal, profile, orders, tracking & returns UI
│   ├── lane4-cart.js              # Persistent slide-out cart drawer & sync
│   ├── lane4-catalog.js           # Dynamic catalog/category hydration
│   ├── lane4-checkout.js          # Quote calculation, address validation, order & UTR upload
│   └── lane4-forms.js             # Contact enquiry, newsletter & product review handlers
│
├── admin/                         # Operations administrative portal
│   ├── index.html                 # Dashboard, analytics, orders, payments, inventory & settings UI
│   └── js/
│       └── admin.js               # Admin auth lock, catalog, fulfillment, GST invoices & exports
│
└── backend/                       # Node.js + Express backend service
    ├── package.json
    ├── .env.example               # Documented environment variable template
    └── src/
        ├── app.js                 # Express app, Helmet CSP, CORS allowlist & dev static guards
        ├── server.js              # HTTP server bootstrap & background outbox worker
        │
        ├── config/                # Environment, Firebase, Cloudinary, Email
        │   ├── cloudinary.js
        │   ├── email.js
        │   ├── environment.js
        │   └── firebaseAdmin.js
        │
        ├── constants/             # Order status transitions & RBAC roles/permissions
        │   ├── index.js
        │   ├── orderStatus.js
        │   └── roles.js
        │
        ├── validators/            # Express-validator middleware schemas
        │   ├── index.js
        │   ├── authValidators.js
        │   ├── formValidators.js
        │   ├── orderValidators.js
        │   ├── paymentValidators.js
        │   └── productValidators.js
        │
        ├── controllers/           # HTTP request handlers
        │   ├── adminController.js
        │   ├── authController.js
        │   ├── cartController.js
        │   ├── categoryController.js
        │   ├── couponController.js
        │   ├── customerController.js
        │   ├── enquiryController.js
        │   ├── newsletterController.js
        │   ├── orderController.js
        │   ├── paymentController.js
        │   ├── productController.js
        │   ├── returnController.js
        │   ├── reviewController.js
        │   └── shippingController.js
        │
        ├── routes/                # Express route modules & master /api router
        │   ├── index.js
        │   ├── adminRoutes.js
        │   ├── authRoutes.js
        │   ├── cartRoutes.js
        │   ├── categoryRoutes.js
        │   ├── couponRoutes.js
        │   ├── customerRoutes.js
        │   ├── enquiryRoutes.js
        │   ├── newsletterRoutes.js
        │   ├── orderRoutes.js
        │   ├── paymentRoutes.js
        │   ├── productRoutes.js
        │   ├── publicConfigRoutes.js
        │   ├── returnRoutes.js
        │   ├── reviewRoutes.js
        │   └── shippingRoutes.js
        │
        ├── services/              # Business logic, transactions & integrations
        │   ├── adminDashboardService.js
        │   ├── authService.js
        │   ├── cartService.js
        │   ├── categoryService.js
        │   ├── couponService.js
        │   ├── csvExportService.js
        │   ├── enquiryService.js
        │   ├── gstInvoiceService.js
        │   ├── inventoryService.js
        │   ├── newsletterService.js
        │   ├── orderService.js
        │   ├── paymentService.js
        │   ├── productService.js
        │   ├── returnService.js
        │   ├── reviewService.js
        │   ├── seedService.js
        │   ├── shippingService.js
        │   ├── staffNotificationService.js
        │   └── storeSettingsService.js
        │
        ├── middleware/            # Auth, RBAC, upload, validation, rate limit & error handlers
        │   ├── authenticate.js
        │   ├── errorHandler.js
        │   ├── notFound.js
        │   ├── rateLimiter.js
        │   ├── requireAdmin.js
        │   ├── requirePermission.js
        │   ├── uploadMiddleware.js
        │   └── validateRequest.js
        │
        ├── utils/                 # Crypto, tokens, security, currency, HTML safety & logging
        │   ├── adminToken.js
        │   ├── currency.js
        │   ├── customerToken.js
        │   ├── htmlSafe.js
        │   ├── jwtSecrets.js
        │   ├── logger.js
        │   ├── orderSecurity.js
        │   ├── passwordHash.js
        │   └── response.js
        │
        └── scripts/               # Operational CLI utilities
            ├── createInitialAdmin.js
            └── reconcileProductionData.js
```

---

## 3. Quick Start Guide

### Prerequisites
- **Node.js** `18.x` or later
- **npm** `9.x` or later

### 1. Install Dependencies
```bash
cd backend
npm install
```

### 2. Configure Environment
Copy the template and fill in credentials (do **not** commit `.env`):
```bash
cp .env.example .env
```
Key production variables in `backend/.env.example`:
- `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, and public `FIREBASE_*` web SDK keys
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- `RESEND_API_KEY` and `EMAIL_FROM` (or `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`)
- `ADMIN_JWT_SECRET`, `CUSTOMER_JWT_SECRET`, and optional `ORDER_ACCESS_SECRET` (must be unique random 64-char hex strings in `NODE_ENV=production`)
- Optional secret rotation keys: `ADMIN_JWT_PREVIOUS_SECRETS`, `CUSTOMER_JWT_PREVIOUS_SECRETS`
- `FRONTEND_URL`, optional `ALLOWED_ORIGINS`, and `SELLER_GSTIN`

### 3. Start the Server Locally
```bash
# Isolated local mode (zero writes to live Firebase/Firestore)
# PowerShell: $env:USE_MEMORY_FIRESTORE='true'; npm start
# Bash:       USE_MEMORY_FIRESTORE=true npm start

# Standard local run (uses backend/.env)
npm start

# Development auto-reload
npm run dev
```

Startup automatic database seeding (`seedService.seedAll()`) is disabled in [backend/src/server.js](backend/src/server.js) so booting against live Firestore never inserts or alters production records unexpectedly. To bootstrap an initial administrator on a brand-new environment using `INITIAL_ADMIN_EMAIL` and `INITIAL_ADMIN_PASSWORD`, run:
```bash
npm run create-admin
```

Local URLs on default `PORT=5000`:
- **Storefront:** `http://localhost:5000/`
- **Shop Catalog:** `http://localhost:5000/shop.html`
- **Checkout:** `http://localhost:5000/checkout.html`
- **Admin Portal:** `http://localhost:5000/admin/`
- **REST API Base:** `http://localhost:5000/api`

---

## 4. Production Deployment Architecture

- **Frontend (Vercel):** Deployed from repository root (`outputDirectory: "."`) via [vercel.json](vercel.json). All `/api/*` and `/health` calls rewrite to the active Render backend (`https://lane-4-ecommerce-hnnt.onrender.com`), with strict CSP and security headers applied.
- **Backend (Render):** Deployed with `Root Directory: backend`, `Build Command: npm install`, `Start Command: npm start`, and `Health Check Path: /api/health` ([render.yaml](render.yaml)).
- **Database & Auth (Firebase Spark / Blaze):** Uses Firestore (`firestore.rules`, `firestore.indexes.json`) and Firebase Authentication.
- **Media & Email:** Cloudinary handles product, QR, and UPI receipt image uploads (`<= 5 MB`, JPEG/PNG/WEBP); Resend API (with `emailOutbox` retry/backoff worker) handles customer & staff notifications.

---

## 5. Indian Manual UPI QR & Exchange Workflow

1. **Checkout Quote & Order Placement**: Cart items are validated against published products and aggregated per SKU before transactional inventory reservation (`pending_payment`), returning a signed `orderAccessToken` for guest access.
2. **Manual UPI Payment**: Customers scan the store QR code or pay via the configured UPI ID from **Admin Portal → Payment Settings**, then submit a 12-digit numeric UTR reference and payment screenshot (`POST /api/payments/proof`). Cart clearing is deferred until proof upload succeeds.
3. **UTR Ledger & Verification**: Duplicate UTRs are checked across existing payments and locked transactionally in `utrLedger`. Order status transitions to `payment_verification`.
4. **Staff Review & Stock Deduction**: Admins inspect the receipt and UTR in `/admin/#payments` and approve (`POST /api/admin/payments/:id/approve`), transitioning the order to `confirmed`, deducting variant stock, and unlocking immutable GST Tax Invoice generation.
5. **Exchange-Only Policy**: As published in [utility-pages/refund-policy.html](utility-pages/refund-policy.html) and [utility-pages/terms-page.html](utility-pages/terms-page.html), the store operates a 7-day exchange policy (no monetary refunds) enforced server-side against delivered & verified orders.

---

## 6. REST API Reference

All responses follow standardized JSON envelopes: `{ success: true, data: ... }` or `{ success: false, error: { code, message } }`.

### Health & Public Configuration
- `GET /health`, `GET /ping`, `GET /api/health` — Service health & integration status
- `GET /api/config/public` — Public Firebase web config & store profile
- `GET /api/public-config`, `GET /api/store/settings`, `GET /api/store/payment-settings`, `GET /api/payments/settings`

### Authentication (`/api/auth`)
- `POST /api/auth/register` — Register customer account (`scrypt` password hashing)
- `POST /api/auth/login` — Customer password or Firebase `idToken` sign-in
- `GET /api/auth/me` — Authenticated user profile (`Bearer` required)
- `POST /api/auth/forgot-password` & `POST /api/auth/reset-password` — Single-use password reset flow
- `POST /api/auth/send-verification-email` & `POST /api/auth/verify-email` — Customer email verification
- `POST /api/auth/admin/login` & `GET /api/auth/admin/verify` — Staff login & session verification

### Customer Account (`/api/customer` — Auth Required)
- `GET /api/customer/profile` & `PATCH /api/customer/profile`
- `GET /api/customer/addresses`, `POST /api/customer/addresses`, `DELETE /api/customer/addresses/:id`

### Catalog, Categories, Cart & Shipping
- `GET /api/products`, `GET /api/products/:slug`, `GET /api/products/id/:id`
- `GET /api/products/:id/reviews` & `POST /api/products/:id/reviews`
- `GET /api/categories`, `GET /api/categories/:slug`, `GET /api/categories/:slug/products`
- `GET /api/cart`, `POST /api/cart/items`, `PATCH /api/cart/items/:itemId`, `DELETE /api/cart/items/:itemId`, `DELETE /api/cart`, `POST /api/cart/merge`
- `POST /api/coupons/validate`
- `GET /api/shipping/settings` & `GET /api/shipping/calculate`

### Checkout, Orders, Payments & Returns
- `POST /api/checkout/quote` — Server-side cart, coupon & shipping quote
- `POST /api/orders` — Transactional order creation & SKU inventory reservation
- `GET /api/orders/my-orders` — Authenticated customer order history
- `POST /api/orders/track` — Guest/customer order lookup (issues `orderAccessToken`)
- `GET /api/orders/:id`, `POST /api/orders/:id/cancel`, `GET /api/orders/:id/invoice`
- `POST /api/payments/proof` & `GET /api/payments/order/:id` — Protected by ownership or `x-order-token`
- `POST /api/enquiries`, `POST /api/newsletter/subscribe`
- `POST /api/returns` & `GET /api/returns/my-returns`

### Admin Portal (`/api/admin` — Admin JWT & RBAC Permission Required)
- `GET /api/admin/dashboard`, `GET /api/admin/logs`
- `GET /api/admin/orders`, `GET /api/admin/orders/:id`, `GET /api/admin/orders/:id/invoice`, `PATCH /api/admin/orders/:id/status`, `POST /api/admin/orders/:id/tracking`, `POST /api/admin/orders/:id/refund`
- `GET /api/admin/payments`, `GET /api/admin/payments/:id`, `POST /api/admin/payments/:id/approve`, `POST /api/admin/payments/:id/reject`, `POST /api/admin/payments/:id/upload-proof`
- `GET/POST/PATCH/DELETE /api/admin/products`, `POST /api/admin/uploads/image`
- `GET/POST/PATCH/DELETE /api/admin/categories`
- `GET /api/admin/inventory`, `PATCH /api/admin/inventory/:sku`
- `GET/POST/PATCH/DELETE /api/admin/coupons`
- `GET/PATCH /api/admin/store/payment-settings`, `POST /api/admin/store/payment-settings/qr-image`, `PATCH /api/admin/store/shipping-settings`, `GET/PATCH /api/admin/store/settings`
- `GET /api/admin/customers`, `GET/PATCH /api/admin/enquiries`, `GET/PATCH/DELETE /api/admin/reviews`, `GET/PATCH /api/admin/returns`
- `GET /api/admin/exports/orders`, `GET /api/admin/exports/inventory`, `GET /api/admin/exports/customers` (streaming CSV exports with formula-injection neutralization and cursor pagination)

---

## 7. Automated Testing & Build Verification

```bash
# Verify storefront and backend build scripts
npm run build
cd backend && npm run build

# Run the isolated backend test suite (when backend/tests/ is present locally)
cd backend && npm test
```

- When `backend/tests/` is present locally (excluded from Git tracking via `.gitignore`), the full Jest suite runs strictly against in-memory Firebase mocks (`NODE_ENV=test`) across **22 suites (299 tests)** covering authentication, RBAC, JWT rotation, payments, duplicate SKU inventory locks, coupons, returns, GST invoices, static/CORS/CSP security, XSS escaping, CSV exports, and end-to-end order journeys.

---

## 8. License & Operational Notice

Confidential and proprietary to **The Lane4 Performance Store (LANE4)**. All rights reserved. Built for production deployment on Vercel, Render, Google Cloud / Firebase, Cloudinary, and Resend.
