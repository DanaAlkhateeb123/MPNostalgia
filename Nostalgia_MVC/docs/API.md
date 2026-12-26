# API overview

All routes are rooted at `/api`. Authentication uses ASP.NET Core Identity cookies; browser API calls must include credentials. `401` means sign in, `403` means the signed-in account lacks the required role.

- `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `GET /auth/providers`, `GET /auth/google`
- `GET /categories`
- `GET /listings`, `GET /listings/{id}`, `GET /listings/mine`, `POST /listings`, `PUT /listings/{id}`, `DELETE /listings/{id}`
- `GET /public/stats`, `GET /categories`
- `GET /listings`, `GET /listings/{id}`, `GET /users/me/listings`, `GET /users/me/listings/analytics`, `POST /listings`, `PUT /listings/{id}`, `DELETE /listings/{id}`
- `GET /auctions`, `GET /auctions/{id}`, `POST /auctions/{id}/bids`, `PUT|DELETE /auctions/{id}/reminder`, `PUT|DELETE /auctions/{id}/auto-bid`, `GET /auctions/live` (event stream)
- `GET /users/me/favorites`, `PUT|DELETE /users/me/favorites/{listingId}`
- `GET /users/me/orders`, `GET /users/me/orders/analytics`, `GET /orders/{id}`, `POST /orders`, `POST /checkout/quote`, order cancellation, shipment, tracking and delivery confirmation routes
- `GET|PUT /users/me`, `GET|PUT /users/me/settings`, `GET|PUT /users/me/delivery-address`, `GET|PUT /users/me/pickup-address`, `PUT /users/me/password`
- `GET /users/me/notifications`, notification read/update/delete routes
- `GET /reviews`, `POST /reviews`, `POST /feedback`, `POST /contact-messages`
- `POST /listings/antique-estimate`, `POST /listings/antique-story`, `GET /listings/{id}/story`
- `GET /discovery/search`, `POST /discovery/photo`, `POST /discovery/price`
- `GET /listings/recently-viewed`
- `GET /orders/images/{imageId}` (the item photo, for the buyer and the seller of the order only)
- `GET /orders/{id}/invoice` (PDF)
- `GET /admin/today`, `GET /admin/today-advice`, `GET /admin/audit-logs`, `GET /admin/audit-logs/export` (ADMIN role)
- `POST /admin/contact-messages/triage` (sorts open messages by importance with a suggested reply), `PUT /admin/contact-messages/{id}/triage` (corrects what a message is about), `POST /admin/contact-messages/{id}/reply` (emails the reply) (ADMIN role)
- `GET /admin/listings/checks` (saved notes on pending listings), `POST /admin/listings/{id}/check` (compares the photo with the title and the price with similar items; it never decides) (ADMIN role)
- `GET /admin/reports/options`, `GET /admin/reports/preview`, `GET /admin/reports/download?format=xlsx|pdf` (sales, orders, listings, members or auctions, with a period, status, category and columns) (ADMIN role)
- `GET /public/announcement`: the line shown on top of the site
- `GET|POST /admin/coupons`, `PUT|DELETE /admin/coupons/{id}` (ADMIN role)
- `/admin` dashboard, listings, feedback, settings, orders, auctions, and users endpoints (ADMIN role)

## Data model notes

The 19 supplied business entities are represented in `Models/Entities.cs` and configured in `Data/ApplicationDbContext.cs`. `NostalgiaUser` extends ASP.NET Core Identity with integer keys; this adds the standard Identity support tables in addition to the 19 business tables. The legacy user password salt/hash columns are replaced by Identity's password-hash mechanism. EF migrations are the sole schema management path; the SQL reference is not run.

The payment intent route returns `501 Not Implemented` until a payment provider is integrated. It does not collect or store card details.
