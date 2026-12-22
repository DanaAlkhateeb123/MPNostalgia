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
builder.Services.AddScoped<Nostalgia_MVC.Services.AssistantChatService>();
builder.Services.AddScoped<Nostalgia_MVC.Services.AssistantSiteContext>();
builder.Services.AddScoped<Nostalgia_MVC.Services.DeliveryAssignmentService>();
builder.Services.AddScoped<Nostalgia_MVC.Services.PickupCodeService>();
builder.Services.AddScoped<Nostalgia_MVC.Services.AuctionLifecycleService>();
builder.Services.AddHostedService<Nostalgia_MVC.Services.AuctionClosingWorker>();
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

var app = builder.Build();

// Configure the HTTP request pipeline.
if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler("/Home/Error");
}
app.UseStaticFiles();
app.UseRouting();

app.UseAuthentication();
app.UseAuthorization();

app.UseStaticFiles();

app.MapStaticAssets();

app.MapControllerRoute(
    name: "default",
    pattern: "{controller=Home}/{action=Index}/{id?}")
    .WithStaticAssets();

// The app connects to the existing Code First schema. Migrations are applied explicitly
// by the developer; startup never inserts sample data or changes the database schema.
await Nostalgia_MVC.Data.AdminBootstrapper.SeedAsync(app.Services, app.Configuration, app.Environment);

app.Run();


