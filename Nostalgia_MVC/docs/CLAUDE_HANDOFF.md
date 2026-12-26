# Nostalgia — Claude handoff brief

## What the project is

Nostalgia is a second-hand marketplace for pre-owned goods, antiques, and collectibles. It supports fixed-price purchases and timed auctions. The distinguishing parts are delivery coordinated inside the platform, pickup-code verification between seller and courier, buyer tracking, and marketplace support through a website-aware assistant.

## Repository and app map

Repository: https://github.com/DanaAlkhateeb123/MPNostalgia

The application is an ASP.NET Core MVC site using EF Core Code First, SQL Server, ASP.NET Core Identity cookie authentication, and a legacy-style multi-page frontend served through Razor views.

- `Controllers/`: API endpoints and page routing.
- `Models/Entities.cs`: marketplace and Identity domain entities.
- `Data/ApplicationDbContext.cs` and `Migrations/`: database mappings and schema history.
- `Services/`: auction closing, delivery offers, pickup codes, email OTP, Jordan time, and assistant context/chat.
- `Views/Pages/`: Razor page shells/routes.
- `wwwroot/legacy/`: main HTML/CSS/JS page experiences and shared components.
- `docs/API.md`: route overview; verify current routes in controllers because this summary can age.

Use the checked-in EF migrations for schema changes. The app currently targets .NET 10 and stores marketplace prices in JOD.

## Roles

- **Visitor:** browse public categories, listings, and auctions; view item details; contact the marketplace.
- **Signed-in member:** can buy, sell, bid, save favorites, manage profile/settings, view their own orders, and submit feedback after a completed order.
- **Seller:** creates a listing, waits for admin review, manages eligible listings, then supplies pickup details and starts preparation after an order.
- **Courier:** receives delivery offers, accepts an offer, verifies seller handoff with the pickup code, delivers the item, and records cash collection for COD.
- **Admin:** reviews listings/auctions, manages users and couriers, oversees orders/deliveries, and handles contact messages/reviews and settings.

## Fixed-price sale and delivery flow

1. Seller submits item details, category, condition, material, price, location, and at least one photo. New listing begins pending review.
2. Admin approves it; the listing becomes published and available to buyers.
3. Buyer selects Purchase Now, gives a delivery address, sees the delivery fee/total, and places an order. Cash on Delivery is available.
4. Order begins at `Order Confirmed`. Seller saves the pickup location/contact details before starting preparation.
5. When preparation begins, the system creates an offer for an active courier automatically. Admin does not normally need to assign the courier manually.
6. Courier accepts, goes to seller, and marks arrival. Seller provides a short-lived pickup verification code; courier submits it to mark the item picked up.
7. Courier starts delivery, then marks delivered. For COD, courier must record cash collection in that action.
8. Buyer confirms receipt. The order reaches `Completed`; COD payment becomes `Paid`; seller payout status becomes `Due` in the current workflow.
9. The buyer can submit marketplace feedback/review after completion. Contact messages are separate from reviews.

Order tracking events are stored and returned to buyer/seller/admin views. Status changes are role- and sequence-dependent.

## Important sale/payment rules

- A buyer cannot buy their own listing.
- A listing with an active order is not available for another order.
- Buyer cancellation is allowed only while the order is in an eligible initial state and before seller pickup details/preparation make it non-cancellable. Check live order state rather than promising cancellation.
- If a paid order is cancelled under the applicable rule, the 5% item commission is retained and the rest is returned: a PayPal payment is refunded automatically (`PaymentService.RefundAsync`, retried by `PaymentRefundService`), and other methods stay a pending refund. This is a workflow record, not proof that a real bank transfer occurred.
- Card and Apple Pay are not integrated. Payment intent returns 501 until a provider is configured. Any JoPACC mode is demo/simulation only; never describe it as a real bank transfer.
- Delivery fees are calculated from the destination coordinates using the configured fee range and distance logic; checkout quote is the source of the final displayed amount.

## Auction flow

1. Seller creates an auction listing with a positive starting price and valid start/end time; it waits for admin review.
2. Admin approval activates the auction. Buyers can bid while it is active/live; the current minimum increment is 10 JOD.
3. Seller/owner cannot bid on their own item. The API validates bidder and timing rules; read `AuctionsApiController` before changing them.
4. A background worker scans for ended auctions about every 10 seconds. On close it records the highest bid as winner and sends winner/seller notifications.
5. Only the recorded winner can check out the ended auction. Checkout then follows the delivery/order flow.

## Courier rules

- Offers are generated after seller starts preparation and has saved pickup details.
- An offer lasts 10 minutes; expired/declined offers can be reassigned according to service rules.
- One courier can have at most 3 open deliveries/offers. Availability displays Available until the capacity limit, then Busy; it is derived from workload, not manually selected. There is no Offline state in the intended workflow.
- Pickup verification codes must not be exposed publicly or sent to the assistant.

## Other features

- Search, ten item categories (Accessories, Antiques, Bags, Books, Clothes, Collectibles, Electronics, Fashion, Furniture, Games), item condition/details, favorites, recently viewed products, selling dashboard, order lists, and tracking.
- Notifications are stored per user with links to relevant pages; read/unread state can be managed.
- Account settings include profile/password and notification preferences (orders, listings, auctions, news). Email confirmation/OTP is part of registration when configured.
- Admin areas cover dashboard, listings, auctions, couriers, deliveries, orders, users, feedback/contact, reports, and settings.
- The website assistant is a read-only Nostalgia help assistant. It uses local Ollama by default, combines a maintained workflow guide with bounded public listing data and the signed-in user’s own orders/listings/auctions/favorites/settings, and must not invent data or perform writes.

## Verified run recorded in the current documentation

On 24 Dec 2026, a normal fixed-price Cash on Delivery cycle was executed on a separate local QA database with buyer, seller, courier, and admin accounts. It passed through listing submission/review, checkout quote, order creation, pickup scheduling, preparation, courier offer/acceptance, pickup-code verification, cash collection, delivery, buyer confirmation, and role-specific reads/tracking. The production database was not used.

One display difference was observed: the admin orders list presents a completed order as `Delivered`, while order details present the canonical status `Completed`. Payment, courier, amounts, and tracking matched. The run did not include an auction winner checkout cycle.

## Working instructions for Claude

1. Treat repository code as the current source of truth; verify controllers, services, and frontend before changing behavior. This handoff is context, not a substitute for reading the code.
2. Before editing, summarize the existing implementation and the smallest relevant files. Preserve the Nostalgia visual system and the established status sequence.
3. Keep backend validation authoritative; do not implement a UI-only state change for order, payment, auction, or courier behavior.
4. Never use the user's production database for test data. Prefer an isolated database and clearly label test accounts/data.
5. Do not claim real online payments, refunds, email delivery, or other external actions unless they are actually connected and verified.
6. After changes, report exactly which files changed and what was verified. Flag any untested auction or payment paths instead of calling them passed.

## Access note

A GitHub link shows the version available on GitHub. Claude Code can inspect and edit a local repository when started in that project folder; Claude's GitHub integration can read connected repository contents. Confirm the repo has the latest changes before relying on the GitHub copy. Run `git status` to see whether local edits are still missing from GitHub.
