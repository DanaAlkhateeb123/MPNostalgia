# Nostalgia MVC 2

ASP.NET Core MVC application using EF Core Code First and SQL Server.

## Open in Visual Studio

Open `Nostalgia_MVC_2.slnx` in Visual Studio, or open `Nostalgia_MVC_2.csproj` directly.

## Run

1. Ensure SQL Server is running and the connection string in `appsettings.json` points to your local instance. The current connection targets the existing `NostalgiaDB` on `localhost` using Windows authentication.
2. From this folder run `dotnet ef database update` to apply the checked-in Code First migrations. The current database has both migrations applied.
3. Run with `dotnet run` or use Visual Studio's Run button.

The 30 frontend pages are MVC Razor views under `Views/Pages` and are available from the root home page and their `/legacy/.../*.html` routes. CSS, JavaScript, images, and reusable page fragments are in `wwwroot/legacy`. Backend source, EF models, context, and migrations live outside `wwwroot`. Existing marketplace prices and new listing prices use JOD. Delivery fee is configured as `Checkout:DeliveryFeeJod` in `appsettings.json`.

Card and Apple Pay checkout intentionally return `501 Not Implemented` until a real payment provider is configured; no fake payment is recorded. Cash on delivery, listing creation/review, favorites, auction bids/reminders, delivery addresses, orders, tracking, notifications, reviews, and contact messages use the database.

## API checks

API routes are listed in `docs/API.md`. The login and registration pages remain in the frontend; the API uses ASP.NET Core Identity cookie authentication for protected actions.
