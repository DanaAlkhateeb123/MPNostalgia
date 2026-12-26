# Nostalgia MVC 2

ASP.NET Core MVC application using EF Core Code First and SQL Server.

## Open in Visual Studio

Open `Nostalgia_MVC_2.slnx` in Visual Studio, or open `Nostalgia_MVC_2.csproj` directly.

## Run

1. Ensure SQL Server is running and the connection string in `appsettings.json` points to your local instance. The current connection targets the existing `NostalgiaDB` on `localhost` using Windows authentication.
2. From this folder run `dotnet ef database update` to apply the checked-in Code First migrations. There are 16 migrations in `Migrations/`.
3. Run with `dotnet run` or use Visual Studio's Run button.

The frontend pages are MVC Razor views under `Views/Pages` and are available from the root home page and their `/legacy/.../*.html` routes. CSS, JavaScript, images, and reusable page fragments are in `wwwroot/legacy`. Backend source, EF models, context, and migrations live outside `wwwroot`. Existing marketplace prices and new listing prices use JOD. The delivery fee depends on distance and stays between the lowest and highest fee. An administrator sets both on the Settings page, with the commission, coupons and site announcement. Payment deadlines for auction winners and unpaid online orders are under `PaymentDeadlines`.

Checkout offers CliQ through the JoPACC sandbox, PayPal (sandbox) and cash on delivery; the first two never move real money ([setup](docs/jopacc-sandbox.md)). Cash on delivery, listing creation/review, favorites, auction bids/reminders, delivery addresses, orders, tracking, notifications, reviews, and contact messages use the database.

## Administrator

The account with this email becomes the administrator when the site starts. Register it on the site first, then save the email outside the source code and restart:

`dotnet user-secrets set "Administrator:Email" "<your email>"`

## Google sign-in

The Google button stays hidden until both keys exist. To turn it on:

1. In Google Cloud Console create an OAuth client of type "Web application" and add `http://localhost:5255/signin-google` as an authorized redirect URI.
2. From this folder save the two values outside the source code:
   `dotnet user-secrets set "Authentication:Google:ClientId" "<client id>"`
   `dotnet user-secrets set "Authentication:Google:ClientSecret" "<client secret>"`
3. Restart the site.

## Live auctions

Every auction has its own room at `/legacy/auction-room/auction-room.html?auction=<id>`. Bids, automatic bids, the two-minute extra time and the result reach open pages through `GET /api/auctions/live` (Server-Sent Events). The gavel in `gavel.webp` is 24 rendered pictures in a 6 by 4 grid.

## Smart help

The assistant, search in your own words, search and listing suggestions from a photo, and the sentence in the administrator's summary use local Ollama models. Their names are under `Assistant` in `appsettings.json`: `OllamaModel` (text), `OllamaVisionModel` (photos) and `OllamaEmbeddingModel` (search). Requests wait in one queue, and the site works without them.

## Audit log

`Services/AuditTrail.cs` records administrator actions and sign-ins in `AuditLogs`. The records can be read and exported at `/legacy/admin-audit/admin-audit.html`; the site refuses to change or delete them.

## API checks

API routes are listed in `docs/API.md`. The login and registration pages remain in the frontend; the API uses ASP.NET Core Identity cookie authentication for protected actions.
