using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;

var builder = WebApplication.CreateBuilder(args);

// Add services to the container.
builder.Services.AddControllersWithViews(options =>
    options.Filters.Add(new AutoValidateAntiforgeryTokenAttribute()));
builder.Services.AddHttpClient("nostalgia-ollama", client => client.Timeout = Timeout.InfiniteTimeSpan);
builder.Services.AddHttpClient<Nostalgia_MVC.Services.JoPaccGateway>(client =>
    {
        if (Uri.TryCreate(builder.Configuration["JoPacc:BaseUrl"], UriKind.Absolute, out var address)) client.BaseAddress = address;
        client.Timeout = TimeSpan.FromSeconds(20);
    })
    .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler { ConnectTimeout = TimeSpan.FromSeconds(8) });
builder.Services.AddHttpClient<Nostalgia_MVC.Services.PayPalGateway>(client =>
    {
        if (Uri.TryCreate(builder.Configuration["PayPal:BaseUrl"], UriKind.Absolute, out var address)) client.BaseAddress = address;
        client.Timeout = TimeSpan.FromSeconds(25);
    })
    .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler { ConnectTimeout = TimeSpan.FromSeconds(8) });
builder.Services.AddScoped<Nostalgia_MVC.Services.PaymentService>();
builder.Services.AddScoped<Nostalgia_MVC.Services.AssistantChatService>();
builder.Services.AddScoped<Nostalgia_MVC.Services.AssistantSiteContext>();
builder.Services.AddScoped<Nostalgia_MVC.Services.ListingPhotoService>();
builder.Services.AddScoped<Nostalgia_MVC.Services.AntiqueStoryService>();
builder.Services.AddScoped<Nostalgia_MVC.Services.LocalAi>();
builder.Services.AddScoped<Nostalgia_MVC.Services.DiscoveryService>();
builder.Services.AddScoped<Nostalgia_MVC.Services.AssistantShoppingService>();
builder.Services.AddScoped<Nostalgia_MVC.Services.AssistantOrdersService>();
builder.Services.AddScoped<Nostalgia_MVC.Services.AssistantNumbersService>();
builder.Services.AddScoped<Nostalgia_MVC.Services.DeliveryAssignmentService>();
builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<Nostalgia_MVC.Services.AuditTrail>();
builder.Services.AddScoped<Nostalgia_MVC.Services.AdminTodayService>();
builder.Services.AddScoped<Nostalgia_MVC.Services.ContactTriageService>();
builder.Services.AddScoped<Nostalgia_MVC.Services.ListingCheckService>();
builder.Services.AddScoped<Nostalgia_MVC.Services.AdminReportService>();
builder.Services.AddScoped<Nostalgia_MVC.Services.SiteRules>();
builder.Services.AddSingleton<Nostalgia_MVC.Services.ReportFiles>();
builder.Services.AddSingleton<Nostalgia_MVC.Services.EmailSender>();
builder.Services.AddScoped<Nostalgia_MVC.Services.PickupCodeService>();
builder.Services.AddScoped<Nostalgia_MVC.Services.NotificationViewService>();
builder.Services.AddSingleton<Nostalgia_MVC.Services.AuctionLiveFeed>();
builder.Services.AddSingleton<Nostalgia_MVC.Services.InvoicePdf>();
builder.Services.AddScoped<Nostalgia_MVC.Services.AuctionBiddingService>();
builder.Services.AddScoped<Nostalgia_MVC.Services.AuctionLifecycleService>();
builder.Services.AddHostedService<Nostalgia_MVC.Services.AuctionClosingWorker>();
builder.Services.AddHostedService<Nostalgia_MVC.Services.PaymentDeadlineService>();
builder.Services.AddHostedService<Nostalgia_MVC.Services.PaymentRefundService>();
builder.Services.AddHostedService<Nostalgia_MVC.Services.EmailDeliveryService>();
builder.Services.AddHostedService<Nostalgia_MVC.Services.DeliveryOfferExpirationService>();
builder.Services.AddDataProtection();
builder.Services.AddScoped<Nostalgia_MVC.Services.EmailOtpService>();
builder.Services.AddAntiforgery(options =>
{
    options.HeaderName = "RequestVerificationToken";
    options.Cookie.Name = "Nostalgia.Antiforgery";
    options.Cookie.HttpOnly = true;
    options.Cookie.SameSite = SameSiteMode.Strict;
    options.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
});
builder.Services.AddDbContext<ApplicationDbContext>(options =>
    options.UseSqlServer(builder.Configuration.GetConnectionString("NostalgiaDB")));
builder.Services.AddIdentity<NostalgiaUser, IdentityRole<int>>(options =>
    {
        options.User.RequireUniqueEmail = true;
        options.Password.RequiredLength = 10;
        options.Password.RequiredUniqueChars = 3;
        options.Password.RequireDigit = true;
        options.Password.RequireUppercase = true;
        options.Password.RequireLowercase = true;
        options.Password.RequireNonAlphanumeric = false;
        options.Lockout.AllowedForNewUsers = true;
        options.Lockout.MaxFailedAccessAttempts = 5;
        options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
    })
    .AddEntityFrameworkStores<ApplicationDbContext>()
    .AddDefaultTokenProviders();
// A deleted account is signed out within a minute.
builder.Services.Configure<SecurityStampValidatorOptions>(options => options.ValidationInterval = TimeSpan.FromMinutes(1));
builder.Services.ConfigureApplicationCookie(options =>
{
    options.Cookie.Name = "Nostalgia.Auth";
    options.Cookie.HttpOnly = true;
    options.Cookie.SameSite = SameSiteMode.Lax;
    options.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
    options.Events.OnRedirectToLogin = context =>
    {
        if (context.Request.Path.StartsWithSegments("/api")) { context.Response.StatusCode = StatusCodes.Status401Unauthorized; return Task.CompletedTask; }
        context.Response.Redirect(context.RedirectUri); return Task.CompletedTask;
    };
    options.Events.OnRedirectToAccessDenied = context =>
    {
        if (context.Request.Path.StartsWithSegments("/api")) { context.Response.StatusCode = StatusCodes.Status403Forbidden; return Task.CompletedTask; }
        context.Response.Redirect(context.RedirectUri); return Task.CompletedTask;
    };
});

// Google sign-in turns on by itself once its two keys are saved (see README).
var google = builder.Configuration.GetSection("Authentication:Google");
if (!string.IsNullOrWhiteSpace(google["ClientId"]) && !string.IsNullOrWhiteSpace(google["ClientSecret"]))
    builder.Services.AddAuthentication().AddOAuth("Google", "Google", options =>
    {
        options.SignInScheme = IdentityConstants.ExternalScheme;
        options.CallbackPath = "/signin-google";
        options.AuthorizationEndpoint = "https://accounts.google.com/o/oauth2/v2/auth";
        options.TokenEndpoint = "https://oauth2.googleapis.com/token";
        options.UserInformationEndpoint = "https://openidconnect.googleapis.com/v1/userinfo";
        options.UsePkce = true;
        options.CorrelationCookie.SameSite = SameSiteMode.Lax;
        options.CorrelationCookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
        options.Scope.Add("openid"); options.Scope.Add("email"); options.Scope.Add("profile");
        google.Bind(options);
        options.ClaimActions.MapJsonKey(System.Security.Claims.ClaimTypes.NameIdentifier, "sub");
        options.ClaimActions.MapJsonKey(System.Security.Claims.ClaimTypes.Email, "email");
        options.ClaimActions.MapJsonKey(System.Security.Claims.ClaimTypes.GivenName, "given_name");
        options.ClaimActions.MapJsonKey(System.Security.Claims.ClaimTypes.Surname, "family_name");
        options.ClaimActions.MapJsonKey("email_verified", "email_verified");
        options.Events.OnCreatingTicket = async context =>
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, context.Options.UserInformationEndpoint);
            request.Headers.Authorization = new("Bearer", context.AccessToken);
            using var response = await context.Backchannel.SendAsync(request, context.HttpContext.RequestAborted);
            response.EnsureSuccessStatusCode();
            using var profile = System.Text.Json.JsonDocument.Parse(await response.Content.ReadAsStringAsync(context.HttpContext.RequestAborted));
            context.RunClaimActions(profile.RootElement);
        };
        // Cancelled or failed at Google: back to the sign-in page with a clear message.
        options.Events.OnRemoteFailure = context =>
        {
            context.Response.Redirect("/legacy/login/login.html?google=failed");
            context.HandleResponse();
            return Task.CompletedTask;
        };
    });

var app = builder.Build();

// Configure the HTTP request pipeline.
if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler("/status/500");
}
// Browser pages get a friendly message; API responses and assets keep their plain status code.
app.UseWhen(context => !context.Request.Path.StartsWithSegments("/api")
        && context.Request.Headers.Accept.ToString().Contains("text/html", StringComparison.OrdinalIgnoreCase),
    pages => pages.UseStatusCodePagesWithReExecute("/status/{0}"));
// Browsers re-check pages, scripts and styles so an update shows without a manual refresh.
app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = context =>
    {
        if (Path.GetExtension(context.File.Name) is ".css" or ".js" or ".html" or ".txt")
            context.Context.Response.Headers.CacheControl = "no-cache";
    }
});
app.UseRouting();

app.UseAuthentication();
app.UseAuthorization();


app.MapStaticAssets();

app.MapControllerRoute(
    name: "default",
    pattern: "{controller=Home}/{action=Index}/{id?}")
    .WithStaticAssets();

// The app connects to the existing Code First schema. Migrations are applied explicitly
// by the developer; startup only adds the base categories when there are none, and never changes the database schema.
// A new database only receives the roles and the fixed category list the site needs.
await Nostalgia_MVC.Data.CategorySeeder.SeedAsync(app.Services);
await Nostalgia_MVC.Data.AdminBootstrapper.SeedAsync(app.Services, app.Configuration, app.Environment);

app.Run();


