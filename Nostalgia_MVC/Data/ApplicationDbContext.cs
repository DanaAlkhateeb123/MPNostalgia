using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Models;

namespace Nostalgia_MVC.Data;

public sealed class ApplicationDbContext(DbContextOptions<ApplicationDbContext> options)
    : IdentityDbContext<NostalgiaUser, Microsoft.AspNetCore.Identity.IdentityRole<int>, int>(options)
{
    public DbSet<UserSettings> UserSettings => Set<UserSettings>();
    public DbSet<UserPickupAddress> UserPickupAddresses => Set<UserPickupAddress>();
    public DbSet<UserDeliveryAddress> UserDeliveryAddresses => Set<UserDeliveryAddress>();
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<Listing> Listings => Set<Listing>();
    public DbSet<ListingImage> ListingImages => Set<ListingImage>();
    public DbSet<ListingStory> ListingStories => Set<ListingStory>();
    public DbSet<ListingView> ListingViews => Set<ListingView>();
    public DbSet<Favorite> Favorites => Set<Favorite>();
    public DbSet<Auction> Auctions => Set<Auction>();
    public DbSet<Bid> Bids => Set<Bid>();
    public DbSet<AuctionAutoBid> AuctionAutoBids => Set<AuctionAutoBid>();
    public DbSet<AuctionReminder> AuctionReminders => Set<AuctionReminder>();
    public DbSet<Order> Orders => Set<Order>();
    public DbSet<Payment> Payments => Set<Payment>();
    public DbSet<PaymentTransaction> PaymentTransactions => Set<PaymentTransaction>();
    public DbSet<Delivery> Deliveries => Set<Delivery>();
    public DbSet<PickupDetails> PickupDetails => Set<PickupDetails>();
    public DbSet<OrderTrackingEvent> OrderTrackingEvents => Set<OrderTrackingEvent>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<EmailJob> EmailJobs => Set<EmailJob>();
    public DbSet<Review> Reviews => Set<Review>();
    public DbSet<Feedback> Feedback => Set<Feedback>();
    public DbSet<ContactTriage> ContactTriages => Set<ContactTriage>();
    public DbSet<ListingCheck> ListingChecks => Set<ListingCheck>();
    public DbSet<AdminSetting> AdminSettings => Set<AdminSetting>();
    public DbSet<SiteSetting> SiteSettings => Set<SiteSetting>();
    public DbSet<Coupon> Coupons => Set<Coupon>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();
    public DbSet<CourierProfile> CourierProfiles => Set<CourierProfile>();
    public DbSet<DeliveryAssignmentOffer> DeliveryAssignmentOffers => Set<DeliveryAssignmentOffer>();

    public override int SaveChanges(bool acceptAllChangesOnSuccess)
    {
        KeepAuditLogsUnchanged();
        QueueNotificationEmails();
        return base.SaveChanges(acceptAllChangesOnSuccess);
    }

    public override Task<int> SaveChangesAsync(bool acceptAllChangesOnSuccess, CancellationToken cancellationToken = default)
    {
        KeepAuditLogsUnchanged();
        QueueNotificationEmails();
        return base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
    }

    // What was written down stays as it was, whatever the code asks for.
    private void KeepAuditLogsUnchanged()
    {
        if (ChangeTracker.Entries<AuditLog>().Any(e => e.State is EntityState.Modified or EntityState.Deleted))
            throw new InvalidOperationException("Audit log entries cannot be changed or deleted.");
    }

    private void QueueNotificationEmails()
    {
        var queued = ChangeTracker.Entries<EmailJob>().Where(e => e.State == EntityState.Added)
            .Select(e => e.Entity.Notification).ToHashSet();
        var notifications = ChangeTracker.Entries<Notification>().Where(e => e.State == EntityState.Added)
            .Select(e => e.Entity).Where(n => !queued.Contains(n)).ToList();
        foreach (var notification in notifications)
            EmailJobs.Add(new EmailJob { UserId = notification.UserId, Notification = notification });
    }

    protected override void OnModelCreating(ModelBuilder b)
    {
        base.OnModelCreating(b);
        b.Entity<AuditLog>(e => {
            e.HasKey(x => x.AuditLogId);
            e.Property(x => x.ActorName).HasMaxLength(160).IsRequired(); e.Property(x => x.Category).HasMaxLength(20).IsRequired(); e.Property(x => x.Action).HasMaxLength(60).IsRequired();
            e.Property(x => x.Target).HasMaxLength(200); e.Property(x => x.Before).HasMaxLength(60); e.Property(x => x.After).HasMaxLength(60); e.Property(x => x.Details).HasMaxLength(500); e.Property(x => x.IpAddress).HasMaxLength(45);
            e.HasIndex(x => x.CreatedAt); e.HasIndex(x => new { x.Category, x.CreatedAt });
        });
        b.Entity<EmailJob>(e => {
            e.HasKey(x => x.Id);
            e.Property(x => x.Kind).HasMaxLength(30).IsRequired();
            e.Property(x => x.Status).HasMaxLength(20).IsRequired();
            e.HasIndex(x => new { x.Status, x.NextAttemptAt });
            e.HasIndex(x => x.NotificationId).IsUnique().HasFilter("[NotificationId] IS NOT NULL");
            e.HasOne<NostalgiaUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Notification).WithMany().HasForeignKey(x => x.NotificationId).OnDelete(DeleteBehavior.SetNull);
        });
        b.Entity<NostalgiaUser>(e => {
            e.ToTable("Users"); e.Property(x => x.Id).HasColumnName("UserID");
            e.Property(x => x.FirstName).HasMaxLength(80).IsRequired(); e.Property(x => x.LastName).HasMaxLength(80).IsRequired();
            e.Property(x => x.Gender).HasMaxLength(30); e.Property(x => x.City).HasMaxLength(100); e.Property(x => x.ProfilePhoto).HasColumnType("nvarchar(max)");
            e.Property(x => x.CreatedAt).HasDefaultValueSql("SYSUTCDATETIME()");
            e.Property(x => x.PhoneNumber).HasMaxLength(30); e.Property(x => x.Email).HasMaxLength(255).IsRequired();
            e.HasIndex(x => x.Email).IsUnique();
        });
        b.Entity<UserSettings>(e => { e.HasKey(x => x.UserSettingsId); e.HasOne(x => x.User).WithOne(x => x.Settings).HasForeignKey<UserSettings>(x => x.UserId).OnDelete(DeleteBehavior.Restrict); });
        b.Entity<UserPickupAddress>(e => { e.HasKey(x => x.UserPickupAddressId); e.HasOne(x => x.User).WithOne(x => x.PickupAddress).HasForeignKey<UserPickupAddress>(x => x.UserId).OnDelete(DeleteBehavior.Restrict); Coordinate(e.Property(x => x.Latitude)); Coordinate(e.Property(x => x.Longitude)); });
        b.Entity<UserDeliveryAddress>(e => { e.HasKey(x => x.UserDeliveryAddressId); e.HasIndex(x => x.UserId).IsUnique(); Address(e.Property(x => x.RecipientName), e.Property(x => x.PhoneNumber), e.Property(x => x.Governorate), e.Property(x => x.City), e.Property(x => x.Street), e.Property(x => x.Building), e.Property(x => x.Unit)); Coordinate(e.Property(x => x.Latitude)); Coordinate(e.Property(x => x.Longitude)); e.HasOne(x => x.User).WithOne(x => x.DeliveryAddress).HasForeignKey<UserDeliveryAddress>(x => x.UserId).OnDelete(DeleteBehavior.Restrict); });
        b.Entity<Category>(e => { e.HasKey(x => x.CategoryId); e.HasIndex(x => x.CategoryKey).IsUnique(); e.HasIndex(x => x.CategoryName).IsUnique(); e.Property(x => x.CategoryKey).HasMaxLength(40).IsRequired(); e.Property(x => x.CategoryName).HasMaxLength(80).IsRequired(); });
        b.Entity<ListingStory>(e => {
            e.HasKey(x => x.ListingId); e.Property(x => x.ListingId).ValueGeneratedNever(); e.Property(x => x.Text).HasMaxLength(1200);
            e.Property(x => x.Period).HasMaxLength(20).IsRequired(); e.Property(x => x.Kind).HasMaxLength(30).IsRequired(); e.Property(x => x.Signs).HasMaxLength(100).IsRequired();
            e.HasOne(x => x.Listing).WithOne(x => x.Story).HasForeignKey<ListingStory>(x => x.ListingId).OnDelete(DeleteBehavior.Cascade);
        });
        b.Entity<Listing>(e => {
            e.HasIndex(x => new { x.SellerId, x.SubmissionId }).IsUnique().HasFilter("[SubmissionId] IS NOT NULL");
            e.HasKey(x => x.ListingId); e.Property(x => x.Title).HasMaxLength(200).IsRequired(); e.Property(x => x.Description).HasColumnType("nvarchar(max)");
            e.Property(x => x.ItemCondition).HasMaxLength(30).IsRequired(); e.Property(x => x.Material).HasMaxLength(150).IsRequired(); e.Property(x => x.ItemLocation).HasMaxLength(200).IsRequired(); e.Property(x => x.ListingType).HasMaxLength(40).IsRequired(); e.Property(x => x.CurrencyCode).HasMaxLength(3).HasDefaultValue("JOD"); e.Property(x => x.Status).HasMaxLength(20).HasDefaultValue("pending");
            Money(e.Property(x => x.Price)); e.ToTable(t => { t.HasCheckConstraint("CK_Listings_Price_NonNegative", "[Price] IS NULL OR [Price] >= 0"); t.HasCheckConstraint("CK_Listings_CurrencyJOD", "[CurrencyCode] = N'JOD'"); });
            e.HasOne(x => x.Seller).WithMany(x => x.Listings).HasForeignKey(x => x.SellerId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Category).WithMany(x => x.Listings).HasForeignKey(x => x.CategoryId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.ReviewedBy).WithMany().HasForeignKey(x => x.ReviewedByUserId).OnDelete(DeleteBehavior.Restrict);
        });
        b.Entity<ListingImage>(e => { e.HasKey(x => x.ListingImageId); e.Property(x => x.ImageSource).HasColumnType("nvarchar(max)").IsRequired(); e.Property(x => x.AltText).HasMaxLength(200); e.HasOne(x => x.Listing).WithMany(x => x.Images).HasForeignKey(x => x.ListingId).OnDelete(DeleteBehavior.Cascade); });
        b.Entity<ListingView>(e => { e.HasKey(x => x.ListingViewId); e.HasIndex(x => new { x.ListingId, x.ViewedAt }); e.HasOne(x => x.Listing).WithMany(x => x.Views).HasForeignKey(x => x.ListingId).OnDelete(DeleteBehavior.Cascade); e.HasOne(x => x.Viewer).WithMany(x => x.Views).HasForeignKey(x => x.ViewerUserId).OnDelete(DeleteBehavior.SetNull); });
        b.Entity<Favorite>(e => { e.HasKey(x => new { x.UserId, x.ListingId }); e.HasOne(x => x.User).WithMany(x => x.Favorites).HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade); e.HasOne(x => x.Listing).WithMany(x => x.Favorites).HasForeignKey(x => x.ListingId).OnDelete(DeleteBehavior.Cascade); });
        b.Entity<Auction>(e => { e.ToTable(t => { t.HasCheckConstraint("CK_Auctions_Prices", "[StartingPrice] >= 0 AND [CurrentBid] >= [StartingPrice]"); t.HasCheckConstraint("CK_Auctions_Dates", "[EndsAt] > [StartsAt]"); t.HasCheckConstraint("CK_Auctions_CurrencyJOD", "[CurrencyCode] = N'JOD'"); }); e.HasKey(x => x.AuctionId); e.HasIndex(x => x.ListingId).IsUnique(); Money(e.Property(x => x.StartingPrice)); Money(e.Property(x => x.CurrentBid)); e.Property(x => x.CurrencyCode).HasMaxLength(3).HasDefaultValue("JOD"); e.Property(x => x.Status).HasMaxLength(20).HasDefaultValue("pending_approval"); e.HasOne(x => x.Listing).WithOne(x => x.Auction).HasForeignKey<Auction>(x => x.ListingId).OnDelete(DeleteBehavior.Restrict); e.HasOne(x => x.Winner).WithMany().HasForeignKey(x => x.WinnerUserId).OnDelete(DeleteBehavior.Restrict); });
        b.Entity<Bid>(e => { e.ToTable(t => t.HasCheckConstraint("CK_Bids_Positive", "[BidAmount] > 0")); e.HasKey(x => x.BidId); Money(e.Property(x => x.BidAmount)); e.HasOne(x => x.Auction).WithMany(x => x.Bids).HasForeignKey(x => x.AuctionId).OnDelete(DeleteBehavior.Restrict); e.HasOne(x => x.Bidder).WithMany().HasForeignKey(x => x.BidderId).OnDelete(DeleteBehavior.Restrict); });
        b.Entity<AuctionAutoBid>(e => { e.ToTable(t => t.HasCheckConstraint("CK_AuctionAutoBids_Positive", "[MaxAmount] > 0")); e.HasKey(x => new { x.AuctionId, x.UserId }); Money(e.Property(x => x.MaxAmount)); e.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade); e.HasOne(x => x.Auction).WithMany().HasForeignKey(x => x.AuctionId).OnDelete(DeleteBehavior.Cascade); });
        b.Entity<AuctionReminder>(e => { e.HasKey(x => new { x.UserId, x.AuctionId }); e.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade); e.HasOne(x => x.Auction).WithMany().HasForeignKey(x => x.AuctionId).OnDelete(DeleteBehavior.Cascade); });
        b.Entity<Order>(e => { e.ToTable(t => { t.HasCheckConstraint("CK_Orders_BuyerSeller", "[BuyerID] <> [SellerID]"); t.HasCheckConstraint("CK_Orders_CurrencyJOD", "[CurrencyCode] = N'JOD'"); }); e.HasKey(x => x.OrderId); e.HasIndex(x => x.OrderNumber).IsUnique(); e.Property(x => x.OrderNumber).HasMaxLength(30).IsRequired(); e.Property(x => x.Status).HasMaxLength(30).HasDefaultValue("Order Confirmed"); e.Property(x => x.CurrencyCode).HasMaxLength(3).HasDefaultValue("JOD"); Money(e.Property(x => x.ItemPrice)); Money(e.Property(x => x.DiscountAmount)); e.Property(x => x.CouponCode).HasMaxLength(40); Money(e.Property(x => x.DeliveryFee)); Money(e.Property(x => x.CommissionAmount)); Money(e.Property(x => x.SellerAmount)); Money(e.Property(x => x.CancellationFee)); Money(e.Property(x => x.TotalAmount)); e.HasOne(x => x.Buyer).WithMany().HasForeignKey(x => x.BuyerId).OnDelete(DeleteBehavior.Restrict); e.HasOne(x => x.Seller).WithMany().HasForeignKey(x => x.SellerId).OnDelete(DeleteBehavior.Restrict); e.HasOne(x => x.Listing).WithMany().HasForeignKey(x => x.ListingId).OnDelete(DeleteBehavior.Restrict); });
        b.Entity<Payment>(e => { e.ToTable(t => t.HasCheckConstraint("CK_Payments_CurrencyJOD", "[CurrencyCode] = N'JOD'")); e.HasKey(x => x.PaymentId); e.HasIndex(x => x.OrderId).IsUnique(); e.Property(x => x.PaymentMethod).HasMaxLength(30).IsRequired(); e.Property(x => x.PaymentStatus).HasMaxLength(20).HasDefaultValue("Pending"); e.Property(x => x.CurrencyCode).HasMaxLength(3).HasDefaultValue("JOD"); e.Property(x => x.ProviderReference).HasMaxLength(200); e.Property(x => x.RefundStatus).HasMaxLength(30).HasDefaultValue("None"); e.Property(x => x.SellerPayoutStatus).HasMaxLength(30).HasDefaultValue("Pending"); Money(e.Property(x => x.Amount)); Money(e.Property(x => x.RefundAmount)); e.HasOne(x => x.Order).WithOne(x => x.Payment).HasForeignKey<Payment>(x => x.OrderId).OnDelete(DeleteBehavior.Restrict); });
        b.Entity<PaymentTransaction>(e => { e.HasKey(x => x.PaymentTransactionId); e.HasIndex(x => x.Reference).IsUnique(); e.HasIndex(x => x.PaymentId).IsUnique().HasFilter("[Status] <> N'Failed'").HasDatabaseName("IX_PaymentTransactions_OneOpen"); e.HasIndex(x => x.CreatedAt); e.Property(x => x.Provider).HasMaxLength(30).IsRequired(); e.Property(x => x.ChargedCurrency).HasMaxLength(3).IsRequired(); Money(e.Property(x => x.ChargedAmount)); e.Property(x => x.Reference).HasMaxLength(40).IsRequired(); e.Property(x => x.Status).HasMaxLength(20).IsRequired(); e.Property(x => x.CurrencyCode).HasMaxLength(3); e.Property(x => x.MessageId).HasMaxLength(100); e.Property(x => x.InstructionId).HasMaxLength(100); e.Property(x => x.ConfirmationId).HasMaxLength(100); e.Property(x => x.FailureReason).HasMaxLength(300); Money(e.Property(x => x.Amount)); e.HasOne(x => x.Payment).WithMany().HasForeignKey(x => x.PaymentId).OnDelete(DeleteBehavior.Restrict); });
        b.Entity<Delivery>(e => { e.HasKey(x => x.DeliveryId); e.HasIndex(x => x.OrderId).IsUnique(); e.HasIndex(x => new { x.CourierId, x.Status }); Address(e.Property(x => x.RecipientName), e.Property(x => x.PhoneNumber), e.Property(x => x.Governorate), e.Property(x => x.City), e.Property(x => x.Street), e.Property(x => x.Building), e.Property(x => x.Unit)); e.Property(x => x.DeliveryNotes).HasMaxLength(500); Money(e.Property(x => x.CashCollectedAmount)); e.Property(x => x.Status).HasMaxLength(30).HasDefaultValue("Pending"); Coordinate(e.Property(x => x.Latitude)); Coordinate(e.Property(x => x.Longitude)); e.HasOne(x => x.Order).WithOne(x => x.Delivery).HasForeignKey<Delivery>(x => x.OrderId).OnDelete(DeleteBehavior.Restrict); e.HasOne(x => x.Courier).WithMany().HasForeignKey(x => x.CourierId).OnDelete(DeleteBehavior.Restrict); });
        b.Entity<CourierProfile>(e => { e.HasKey(x => x.UserId); e.Property(x => x.Availability).HasMaxLength(20).HasDefaultValue("Available"); e.Property(x => x.TransportMethod).HasMaxLength(40); Coordinate(e.Property(x => x.HomeLatitude)); Coordinate(e.Property(x => x.HomeLongitude)); e.HasOne(x => x.User).WithOne(x => x.CourierProfile).HasForeignKey<CourierProfile>(x => x.UserId).OnDelete(DeleteBehavior.Restrict); });
        b.Entity<DeliveryAssignmentOffer>(e => { e.HasKey(x => x.OfferId); e.HasIndex(x => x.DeliveryId).IsUnique().HasFilter("[Status] = N'Pending'"); e.HasIndex(x => new { x.CourierId, x.Status, x.ExpiresAt }); e.Property(x => x.Status).HasMaxLength(20).IsRequired(); e.HasOne(x => x.Delivery).WithMany(x => x.Offers).HasForeignKey(x => x.DeliveryId).OnDelete(DeleteBehavior.Restrict); e.HasOne(x => x.Courier).WithMany().HasForeignKey(x => x.CourierId).OnDelete(DeleteBehavior.Restrict); });
        b.Entity<PickupDetails>(e => { e.HasKey(x => x.PickupDetailsId); e.HasIndex(x => x.DeliveryId).IsUnique(); Address(e.Property(x => x.ContactName), e.Property(x => x.PhoneNumber), e.Property(x => x.Governorate), e.Property(x => x.City), e.Property(x => x.Street), e.Property(x => x.Building), e.Property(x => x.Unit)); e.Property(x => x.PickupNotes).HasMaxLength(500); e.Property(x => x.Status).HasMaxLength(30).HasDefaultValue("scheduled"); e.Property(x => x.VerificationCodeSalt).HasMaxLength(32); e.Property(x => x.VerificationCodeHash).HasMaxLength(64); e.Property(x => x.VerificationCodeProtected).HasMaxLength(500); Coordinate(e.Property(x => x.Latitude)); Coordinate(e.Property(x => x.Longitude)); e.HasOne(x => x.Delivery).WithOne(x => x.PickupDetails).HasForeignKey<PickupDetails>(x => x.DeliveryId).OnDelete(DeleteBehavior.Restrict); });
        b.Entity<OrderTrackingEvent>(e => { e.HasKey(x => x.TrackingEventId); e.Property(x => x.Status).HasMaxLength(30).IsRequired(); e.Property(x => x.Description).HasMaxLength(500); e.Property(x => x.Location).HasMaxLength(200); e.HasOne(x => x.Order).WithMany(x => x.TrackingEvents).HasForeignKey(x => x.OrderId).OnDelete(DeleteBehavior.Restrict); e.HasOne(x => x.RecordedBy).WithMany().HasForeignKey(x => x.RecordedByUserId).OnDelete(DeleteBehavior.Restrict); });
        b.Entity<Notification>(e => { e.HasKey(x => x.NotificationId); e.Property(x => x.Category).HasMaxLength(30).IsRequired(); e.Property(x => x.NotificationType).HasMaxLength(50); e.Property(x => x.Title).HasMaxLength(200).IsRequired(); e.Property(x => x.Body).HasColumnType("nvarchar(max)").IsRequired(); e.Property(x => x.ActionText).HasMaxLength(100); e.Property(x => x.Href).HasMaxLength(500); e.HasOne<NostalgiaUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict); e.HasOne(x => x.Order).WithMany().HasForeignKey(x => x.OrderId).OnDelete(DeleteBehavior.Restrict); e.HasOne(x => x.Listing).WithMany().HasForeignKey(x => x.ListingId).OnDelete(DeleteBehavior.Restrict); e.HasOne<Auction>().WithMany().HasForeignKey(x => x.AuctionId).OnDelete(DeleteBehavior.Restrict); });
        b.Entity<Review>(e => { e.ToTable(t => t.HasCheckConstraint("CK_Reviews_Ratings", "[SatisfactionRating] BETWEEN 1 AND 5 AND [SellerRating] BETWEEN 1 AND 5")); e.HasKey(x => x.ReviewId); e.HasIndex(x => x.OrderId).IsUnique(); e.Property(x => x.ReviewText).HasColumnType("nvarchar(max)").IsRequired(); e.Property(x => x.FollowUpEmail).HasMaxLength(255); e.HasOne(x => x.Order).WithOne(x => x.Review).HasForeignKey<Review>(x => x.OrderId).OnDelete(DeleteBehavior.Restrict); });
        b.Entity<Feedback>(e => { e.HasKey(x => x.FeedbackId); e.Property(x => x.Name).HasMaxLength(160).IsRequired(); e.Property(x => x.Email).HasMaxLength(255).IsRequired(); e.Property(x => x.Topic).HasMaxLength(80).IsRequired(); e.Property(x => x.MessageText).HasColumnType("nvarchar(max)").IsRequired(); e.Property(x => x.Status).HasMaxLength(20).HasDefaultValue("New"); e.Property(x => x.AdminNote).HasColumnType("nvarchar(max)"); e.HasOne<NostalgiaUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict); });
        b.Entity<ContactTriage>(e => { e.HasKey(x => x.FeedbackId); e.Property(x => x.FeedbackId).ValueGeneratedNever(); e.Property(x => x.Kind).HasMaxLength(30).IsRequired(); e.HasOne(x => x.Feedback).WithOne().HasForeignKey<ContactTriage>(x => x.FeedbackId).OnDelete(DeleteBehavior.Cascade); });
        b.Entity<ListingCheck>(e => { e.HasKey(x => x.ListingId); e.Property(x => x.ListingId).ValueGeneratedNever(); e.Property(x => x.Fingerprint).HasMaxLength(64).IsRequired(); e.Property(x => x.PhotoShows).HasMaxLength(80); Money(e.Property(x => x.SimilarLow)); Money(e.Property(x => x.SimilarHigh)); e.HasOne(x => x.Listing).WithOne().HasForeignKey<ListingCheck>(x => x.ListingId).OnDelete(DeleteBehavior.Cascade); });
        b.Entity<SiteSetting>(e => { e.HasKey(x => x.SiteSettingId); e.Property(x => x.SiteSettingId).ValueGeneratedNever(); e.ToTable(t => t.HasCheckConstraint("CK_SiteSettings_OnlyOne", "[SiteSettingId] = 1")); Money(e.Property(x => x.MinimumDeliveryFee)); Money(e.Property(x => x.MaximumDeliveryFee)); e.Property(x => x.CommissionPercent).HasPrecision(5, 2); e.Property(x => x.Announcement).HasMaxLength(160); e.Property(x => x.AnnouncementArabic).HasMaxLength(160); });
        b.Entity<Coupon>(e => { e.HasKey(x => x.CouponId); e.Property(x => x.Code).HasMaxLength(40).IsRequired(); e.HasIndex(x => x.Code).IsUnique(); e.Property(x => x.Percent).HasPrecision(5, 2); e.Property(x => x.MaxDiscount).HasPrecision(18, 2); });
        b.Entity<AdminSetting>(e => { e.HasKey(x => x.AdminSettingsId); e.HasIndex(x => x.AdminUserId).IsUnique(); e.Property(x => x.MarketplaceName).HasMaxLength(100).HasDefaultValue("Nostalgia"); e.Property(x => x.DisplayCurrency).HasMaxLength(3).HasDefaultValue("JOD"); e.Property(x => x.SupportEmail).HasMaxLength(255); e.Property(x => x.Announcement).HasColumnType("nvarchar(max)"); e.HasOne(x => x.AdminUser).WithMany().HasForeignKey(x => x.AdminUserId).OnDelete(DeleteBehavior.Restrict); });
    }

    private static void Money(Microsoft.EntityFrameworkCore.Metadata.Builders.PropertyBuilder<decimal> p) => p.HasPrecision(10, 2);
    private static void Money(Microsoft.EntityFrameworkCore.Metadata.Builders.PropertyBuilder<decimal?> p) => p.HasPrecision(10, 2);
    private static void Coordinate(Microsoft.EntityFrameworkCore.Metadata.Builders.PropertyBuilder<decimal> p) => p.HasPrecision(9, 6);
    private static void Coordinate(Microsoft.EntityFrameworkCore.Metadata.Builders.PropertyBuilder<decimal?> p) => p.HasPrecision(9, 6);
    private static void Address(Microsoft.EntityFrameworkCore.Metadata.Builders.PropertyBuilder<string> name, Microsoft.EntityFrameworkCore.Metadata.Builders.PropertyBuilder<string> phone, Microsoft.EntityFrameworkCore.Metadata.Builders.PropertyBuilder<string> gov, Microsoft.EntityFrameworkCore.Metadata.Builders.PropertyBuilder<string> city, Microsoft.EntityFrameworkCore.Metadata.Builders.PropertyBuilder<string> street, Microsoft.EntityFrameworkCore.Metadata.Builders.PropertyBuilder<string> building, Microsoft.EntityFrameworkCore.Metadata.Builders.PropertyBuilder<string?> unit)
    { name.HasMaxLength(160).IsRequired(); phone.HasMaxLength(30).IsRequired(); gov.HasMaxLength(80).IsRequired(); city.HasMaxLength(100).IsRequired(); street.HasMaxLength(200).IsRequired(); building.HasMaxLength(80).IsRequired(); unit.HasMaxLength(80); }
}

