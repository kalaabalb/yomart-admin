# YoMart Admin

React administrator dashboard for managing the YoMart catalog, categories, brands, collections, posters, orders, payment settings and customer-facing store configuration.

## Deployment

- Admin: https://yomart-admin.onrender.com
- API: https://yomart-api.onrender.com
- The API runtime is production; the current admin static build remains staging/noindex pending final owner/legal/catalogue approval.
- The admin reads/writes live API-backed data after authentication. Use the actual owner/admin account; do not create demo users or fake orders for screenshots.

### Production build origin separation

Production builds must explicitly identify the API and site origin. When no separate staging deployment exists, set `YOMART_NO_STAGING_API=true` and `YOMART_NO_STAGING_SITE=true`; leave the corresponding staging-origin lists unset or empty. These assertions are production-only and cannot be combined with non-empty staging-origin lists. If staging deployments exist, omit the assertions and provide valid, non-empty `YOMART_STAGING_API_ORIGINS` and `YOMART_STAGING_SITE_ORIGINS`. All provided origins are strictly validated, and a production target matching a listed staging origin is rejected.

For local production validation, use `YOMART_BUILD_ENV=production`, `VITE_API_BASE_URL=https://yomart-api.onrender.com`, `YOMART_EXPECTED_API_ORIGIN=https://yomart-api.onrender.com`, and `VITE_EXPECTED_SITE_ORIGIN=https://yomart-admin.onrender.com`, plus the two no-staging assertions above. This is build validation only; it does not change Render or approve a production deployment.

## Current data boundary — 12 November 2026

The connected Atlas Free database is the active production database, despite historical project/database names containing “Staging”. It contains 8 active synthetic catalogue products, 2 inactive historical test fixtures, 4 categories, 4 subcategories, 2 brands, 2 collections, 2 posters, one admin account, one customer account, and zero orders/payment proofs.

Prices and stock are illustrative only. Production checkout is disabled. Public catalog endpoints hide synthetic price/stock fields; authenticated admin product endpoints retain them so the owner can review/update the records. The enabled manual payment method is **Cash at shop or handover**; no online gateway is configured.

## Visual evidence

Real desktop and mobile screenshots of the admin sign-in page are captured by the web repository's CI workflow. The authenticated dashboard, product CRUD, collections/posters, orders and payment-settings screenshots still require owner login; no admin password is stored in this repository or chat.

See [YoMart launch readiness](https://github.com/kalaabalb/yomart-docs/blob/main/docs/launch/readiness.md) and the [production cutover runbook](https://github.com/kalaabalb/yomart-docs/blob/main/docs/launch/production-cutover-runbook.md).
