IF OBJECT_ID(N'[__EFMigrationsHistory]') IS NULL
BEGIN
    CREATE TABLE [__EFMigrationsHistory] (
        [MigrationId] nvarchar(150) NOT NULL,
        [ProductVersion] nvarchar(32) NOT NULL,
        CONSTRAINT [PK___EFMigrationsHistory] PRIMARY KEY ([MigrationId])
    );
END;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE TABLE [AspNetRoles] (
        [Id] int NOT NULL IDENTITY,
        [Name] nvarchar(256) NULL,
        [NormalizedName] nvarchar(256) NULL,
        [ConcurrencyStamp] nvarchar(max) NULL,
        CONSTRAINT [PK_AspNetRoles] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE TABLE [Categories] (
        [CategoryId] int NOT NULL IDENTITY,
        [CategoryKey] nvarchar(40) NOT NULL,
        [CategoryName] nvarchar(80) NOT NULL,
        [IsActive] bit NOT NULL,
        CONSTRAINT [PK_Categories] PRIMARY KEY ([CategoryId])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE TABLE [Users] (
        [UserID] int NOT NULL IDENTITY,
        [FirstName] nvarchar(80) NOT NULL,
        [LastName] nvarchar(80) NOT NULL,
        [Gender] nvarchar(30) NULL,
        [City] nvarchar(100) NULL,
        [ProfilePhoto] nvarchar(max) NULL,
        [CreatedAt] datetime2 NOT NULL DEFAULT (SYSUTCDATETIME()),
        [UserName] nvarchar(256) NULL,
        [NormalizedUserName] nvarchar(256) NULL,
        [Email] nvarchar(255) NOT NULL,
        [NormalizedEmail] nvarchar(256) NULL,
        [EmailConfirmed] bit NOT NULL,
        [PasswordHash] nvarchar(max) NULL,
        [SecurityStamp] nvarchar(max) NULL,
        [ConcurrencyStamp] nvarchar(max) NULL,
        [PhoneNumber] nvarchar(30) NULL,
        [PhoneNumberConfirmed] bit NOT NULL,
        [TwoFactorEnabled] bit NOT NULL,
        [LockoutEnd] datetimeoffset NULL,
        [LockoutEnabled] bit NOT NULL,
        [AccessFailedCount] int NOT NULL,
        CONSTRAINT [PK_Users] PRIMARY KEY ([UserID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE TABLE [AspNetRoleClaims] (
        [Id] int NOT NULL IDENTITY,
        [RoleId] int NOT NULL,
        [ClaimType] nvarchar(max) NULL,
        [ClaimValue] nvarchar(max) NULL,
        CONSTRAINT [PK_AspNetRoleClaims] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_AspNetRoleClaims_AspNetRoles_RoleId] FOREIGN KEY ([RoleId]) REFERENCES [AspNetRoles] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE TABLE [AdminSettings] (
        [AdminSettingsId] int NOT NULL IDENTITY,
        [AdminUserId] int NOT NULL,
        [MarketplaceName] nvarchar(100) NOT NULL DEFAULT N'Nostalgia',
        [DisplayCurrency] nvarchar(3) NOT NULL DEFAULT N'JOD',
        [SupportEmail] nvarchar(255) NULL,
        [Announcement] nvarchar(max) NULL,
        [ListingAlerts] bit NOT NULL,
        [OrderAlerts] bit NOT NULL,
        [AuctionAlerts] bit NOT NULL,
        [WeeklySummary] bit NOT NULL,
        CONSTRAINT [PK_AdminSettings] PRIMARY KEY ([AdminSettingsId]),
        CONSTRAINT [FK_AdminSettings_Users_AdminUserId] FOREIGN KEY ([AdminUserId]) REFERENCES [Users] ([UserID]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE TABLE [AspNetUserClaims] (
        [Id] int NOT NULL IDENTITY,
        [UserId] int NOT NULL,
        [ClaimType] nvarchar(max) NULL,
        [ClaimValue] nvarchar(max) NULL,
        CONSTRAINT [PK_AspNetUserClaims] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_AspNetUserClaims_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([UserID]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE TABLE [AspNetUserLogins] (
        [LoginProvider] nvarchar(450) NOT NULL,
        [ProviderKey] nvarchar(450) NOT NULL,
        [ProviderDisplayName] nvarchar(max) NULL,
        [UserId] int NOT NULL,
        CONSTRAINT [PK_AspNetUserLogins] PRIMARY KEY ([LoginProvider], [ProviderKey]),
        CONSTRAINT [FK_AspNetUserLogins_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([UserID]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE TABLE [AspNetUserRoles] (
        [UserId] int NOT NULL,
        [RoleId] int NOT NULL,
        CONSTRAINT [PK_AspNetUserRoles] PRIMARY KEY ([UserId], [RoleId]),
        CONSTRAINT [FK_AspNetUserRoles_AspNetRoles_RoleId] FOREIGN KEY ([RoleId]) REFERENCES [AspNetRoles] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_AspNetUserRoles_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([UserID]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE TABLE [AspNetUserTokens] (
        [UserId] int NOT NULL,
        [LoginProvider] nvarchar(450) NOT NULL,
        [Name] nvarchar(450) NOT NULL,
        [Value] nvarchar(max) NULL,
        CONSTRAINT [PK_AspNetUserTokens] PRIMARY KEY ([UserId], [LoginProvider], [Name]),
        CONSTRAINT [FK_AspNetUserTokens_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([UserID]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE TABLE [Feedback] (
        [FeedbackId] int NOT NULL IDENTITY,
        [UserId] int NULL,
        [Name] nvarchar(160) NOT NULL,
        [Email] nvarchar(255) NOT NULL,
        [Topic] nvarchar(80) NOT NULL,
        [MessageText] nvarchar(max) NOT NULL,
        [Status] nvarchar(20) NOT NULL DEFAULT N'New',
        [AdminNote] nvarchar(max) NULL,
        [SubmittedAt] datetime2 NOT NULL,
        [ReviewedAt] datetime2 NULL,
        CONSTRAINT [PK_Feedback] PRIMARY KEY ([FeedbackId]),
        CONSTRAINT [FK_Feedback_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([UserID]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE TABLE [Listings] (
        [ListingId] int NOT NULL IDENTITY,
        [SellerId] int NOT NULL,
        [CategoryId] int NOT NULL,
        [Title] nvarchar(200) NOT NULL,
        [Description] nvarchar(max) NULL,
        [ItemCondition] nvarchar(30) NOT NULL,
        [Material] nvarchar(150) NOT NULL,
        [ItemLocation] nvarchar(200) NOT NULL,
        [ListingType] nvarchar(40) NOT NULL,
        [Price] decimal(10,2) NULL,
        [CurrencyCode] nvarchar(3) NOT NULL DEFAULT N'JOD',
        [Status] nvarchar(20) NOT NULL DEFAULT N'pending',
        [ReviewReason] nvarchar(max) NULL,
        [PreviousReviewReason] nvarchar(max) NULL,
        [SubmittedAt] datetime2 NOT NULL,
        [ReviewedAt] datetime2 NULL,
        [ReviewedByUserId] int NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_Listings] PRIMARY KEY ([ListingId]),
        CONSTRAINT [CK_Listings_Price_NonNegative] CHECK ([Price] IS NULL OR [Price] >= 0),
        CONSTRAINT [FK_Listings_Categories_CategoryId] FOREIGN KEY ([CategoryId]) REFERENCES [Categories] ([CategoryId]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Listings_Users_ReviewedByUserId] FOREIGN KEY ([ReviewedByUserId]) REFERENCES [Users] ([UserID]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Listings_Users_SellerId] FOREIGN KEY ([SellerId]) REFERENCES [Users] ([UserID]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE TABLE [UserPickupAddresses] (
        [UserPickupAddressId] int NOT NULL IDENTITY,
        [UserId] int NOT NULL,
        [ContactName] nvarchar(max) NOT NULL,
        [PhoneNumber] nvarchar(max) NOT NULL,
        [Governorate] nvarchar(max) NOT NULL,
        [City] nvarchar(max) NOT NULL,
        [Street] nvarchar(max) NOT NULL,
        [Building] nvarchar(max) NOT NULL,
        [Unit] nvarchar(max) NULL,
        [Notes] nvarchar(max) NULL,
        [Latitude] decimal(9,6) NOT NULL,
        [Longitude] decimal(9,6) NOT NULL,
        [UpdatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_UserPickupAddresses] PRIMARY KEY ([UserPickupAddressId]),
        CONSTRAINT [FK_UserPickupAddresses_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([UserID]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE TABLE [UserSettings] (
        [UserSettingsId] int NOT NULL IDENTITY,
        [UserId] int NOT NULL,
        [OrderUpdates] bit NOT NULL,
        [ListingUpdates] bit NOT NULL,
        [AuctionUpdates] bit NOT NULL,
        [NewsUpdates] bit NOT NULL,
        CONSTRAINT [PK_UserSettings] PRIMARY KEY ([UserSettingsId]),
        CONSTRAINT [FK_UserSettings_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([UserID]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE TABLE [Auctions] (
        [AuctionId] int NOT NULL IDENTITY,
        [ListingId] int NOT NULL,
        [StartingPrice] decimal(10,2) NOT NULL,
        [CurrentBid] decimal(10,2) NOT NULL,
        [CurrencyCode] nvarchar(3) NOT NULL DEFAULT N'JOD',
        [StartsAt] datetime2 NOT NULL,
        [EndsAt] datetime2 NOT NULL,
        [Status] nvarchar(20) NOT NULL DEFAULT N'pending_approval',
        [WinnerUserId] int NULL,
        [ClosedAt] datetime2 NULL,
        CONSTRAINT [PK_Auctions] PRIMARY KEY ([AuctionId]),
        CONSTRAINT [CK_Auctions_Dates] CHECK ([EndsAt] > [StartsAt]),
        CONSTRAINT [CK_Auctions_Prices] CHECK ([StartingPrice] >= 0 AND [CurrentBid] >= [StartingPrice]),
        CONSTRAINT [FK_Auctions_Listings_ListingId] FOREIGN KEY ([ListingId]) REFERENCES [Listings] ([ListingId]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Auctions_Users_WinnerUserId] FOREIGN KEY ([WinnerUserId]) REFERENCES [Users] ([UserID]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE TABLE [Favorites] (
        [UserId] int NOT NULL,
        [ListingId] int NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_Favorites] PRIMARY KEY ([UserId], [ListingId]),
        CONSTRAINT [FK_Favorites_Listings_ListingId] FOREIGN KEY ([ListingId]) REFERENCES [Listings] ([ListingId]) ON DELETE CASCADE,
        CONSTRAINT [FK_Favorites_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([UserID]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE TABLE [ListingImages] (
        [ListingImageId] int NOT NULL IDENTITY,
        [ListingId] int NOT NULL,
        [ImageSource] nvarchar(max) NOT NULL,
        [AltText] nvarchar(200) NULL,
        [SortOrder] int NOT NULL,
        CONSTRAINT [PK_ListingImages] PRIMARY KEY ([ListingImageId]),
        CONSTRAINT [FK_ListingImages_Listings_ListingId] FOREIGN KEY ([ListingId]) REFERENCES [Listings] ([ListingId]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE TABLE [Orders] (
        [OrderId] int NOT NULL IDENTITY,
        [OrderNumber] nvarchar(30) NOT NULL,
        [BuyerId] int NOT NULL,
        [SellerId] int NOT NULL,
        [ListingId] int NOT NULL,
        [Status] nvarchar(30) NOT NULL DEFAULT N'Order Confirmed',
        [ItemPrice] decimal(10,2) NOT NULL,
        [DeliveryFee] decimal(10,2) NOT NULL,
        [CommissionAmount] decimal(10,2) NOT NULL,
        [SellerAmount] decimal(10,2) NOT NULL,
        [CancellationFee] decimal(10,2) NOT NULL,
        [CancelledAt] datetime2 NULL,
        [TotalAmount] decimal(10,2) NOT NULL,
        [CurrencyCode] nvarchar(3) NOT NULL DEFAULT N'JOD',
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_Orders] PRIMARY KEY ([OrderId]),
        CONSTRAINT [CK_Orders_BuyerSeller] CHECK ([BuyerID] <> [SellerID]),
        CONSTRAINT [FK_Orders_Listings_ListingId] FOREIGN KEY ([ListingId]) REFERENCES [Listings] ([ListingId]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Orders_Users_BuyerId] FOREIGN KEY ([BuyerId]) REFERENCES [Users] ([UserID]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Orders_Users_SellerId] FOREIGN KEY ([SellerId]) REFERENCES [Users] ([UserID]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE TABLE [AuctionReminders] (
        [UserId] int NOT NULL,
        [AuctionId] int NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_AuctionReminders] PRIMARY KEY ([UserId], [AuctionId]),
        CONSTRAINT [FK_AuctionReminders_Auctions_AuctionId] FOREIGN KEY ([AuctionId]) REFERENCES [Auctions] ([AuctionId]) ON DELETE CASCADE,
        CONSTRAINT [FK_AuctionReminders_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([UserID]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE TABLE [Bids] (
        [BidId] int NOT NULL IDENTITY,
        [AuctionId] int NOT NULL,
        [BidderId] int NOT NULL,
        [BidAmount] decimal(10,2) NOT NULL,
        [BidTime] datetime2 NOT NULL,
        CONSTRAINT [PK_Bids] PRIMARY KEY ([BidId]),
        CONSTRAINT [CK_Bids_Positive] CHECK ([BidAmount] > 0),
        CONSTRAINT [FK_Bids_Auctions_AuctionId] FOREIGN KEY ([AuctionId]) REFERENCES [Auctions] ([AuctionId]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Bids_Users_BidderId] FOREIGN KEY ([BidderId]) REFERENCES [Users] ([UserID]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE TABLE [Deliveries] (
        [DeliveryId] int NOT NULL IDENTITY,
        [OrderId] int NOT NULL,
        [RecipientName] nvarchar(160) NOT NULL,
        [PhoneNumber] nvarchar(30) NOT NULL,
        [Governorate] nvarchar(80) NOT NULL,
        [City] nvarchar(100) NOT NULL,
        [Street] nvarchar(200) NOT NULL,
        [Building] nvarchar(80) NOT NULL,
        [Unit] nvarchar(80) NULL,
        [DeliveryNotes] nvarchar(500) NULL,
        [Latitude] decimal(9,6) NULL,
        [Longitude] decimal(9,6) NULL,
        [Status] nvarchar(30) NOT NULL DEFAULT N'Pending',
        CONSTRAINT [PK_Deliveries] PRIMARY KEY ([DeliveryId]),
        CONSTRAINT [FK_Deliveries_Orders_OrderId] FOREIGN KEY ([OrderId]) REFERENCES [Orders] ([OrderId]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE TABLE [Notifications] (
        [NotificationId] int NOT NULL IDENTITY,
        [UserId] int NOT NULL,
        [Category] nvarchar(30) NOT NULL,
        [NotificationType] nvarchar(50) NULL,
        [Title] nvarchar(200) NOT NULL,
        [Body] nvarchar(max) NOT NULL,
        [ActionText] nvarchar(100) NULL,
        [Href] nvarchar(500) NULL,
        [IsRead] bit NOT NULL,
        [OrderId] int NULL,
        [ListingId] int NULL,
        [AuctionId] int NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_Notifications] PRIMARY KEY ([NotificationId]),
        CONSTRAINT [FK_Notifications_Auctions_AuctionId] FOREIGN KEY ([AuctionId]) REFERENCES [Auctions] ([AuctionId]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Notifications_Listings_ListingId] FOREIGN KEY ([ListingId]) REFERENCES [Listings] ([ListingId]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Notifications_Orders_OrderId] FOREIGN KEY ([OrderId]) REFERENCES [Orders] ([OrderId]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Notifications_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([UserID]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE TABLE [OrderTrackingEvents] (
        [TrackingEventId] int NOT NULL IDENTITY,
        [OrderId] int NOT NULL,
        [Status] nvarchar(30) NOT NULL,
        [Description] nvarchar(500) NULL,
        [Location] nvarchar(200) NULL,
        [EventAt] datetime2 NOT NULL,
        [RecordedByUserId] int NULL,
        CONSTRAINT [PK_OrderTrackingEvents] PRIMARY KEY ([TrackingEventId]),
        CONSTRAINT [FK_OrderTrackingEvents_Orders_OrderId] FOREIGN KEY ([OrderId]) REFERENCES [Orders] ([OrderId]) ON DELETE NO ACTION,
        CONSTRAINT [FK_OrderTrackingEvents_Users_RecordedByUserId] FOREIGN KEY ([RecordedByUserId]) REFERENCES [Users] ([UserID]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE TABLE [Payments] (
        [PaymentId] int NOT NULL IDENTITY,
        [OrderId] int NOT NULL,
        [PaymentMethod] nvarchar(30) NOT NULL,
        [PaymentStatus] nvarchar(20) NOT NULL DEFAULT N'Pending',
        [Amount] decimal(10,2) NOT NULL,
        [CurrencyCode] nvarchar(3) NOT NULL DEFAULT N'JOD',
        [ProviderReference] nvarchar(200) NULL,
        [PaidAt] datetime2 NULL,
        [RefundAmount] decimal(10,2) NOT NULL,
        [RefundStatus] nvarchar(30) NULL DEFAULT N'None',
        [RefundedAt] datetime2 NULL,
        [SellerPayoutStatus] nvarchar(30) NOT NULL DEFAULT N'Pending',
        [SellerPaidAt] datetime2 NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_Payments] PRIMARY KEY ([PaymentId]),
        CONSTRAINT [FK_Payments_Orders_OrderId] FOREIGN KEY ([OrderId]) REFERENCES [Orders] ([OrderId]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE TABLE [Reviews] (
        [ReviewId] int NOT NULL IDENTITY,
        [OrderId] int NOT NULL,
        [SatisfactionRating] int NOT NULL,
        [SellerRating] int NOT NULL,
        [ReviewText] nvarchar(max) NOT NULL,
        [FollowUpEmail] nvarchar(255) NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_Reviews] PRIMARY KEY ([ReviewId]),
        CONSTRAINT [CK_Reviews_Ratings] CHECK ([SatisfactionRating] BETWEEN 1 AND 5 AND [SellerRating] BETWEEN 1 AND 5),
        CONSTRAINT [FK_Reviews_Orders_OrderId] FOREIGN KEY ([OrderId]) REFERENCES [Orders] ([OrderId]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE TABLE [PickupDetails] (
        [PickupDetailsId] int NOT NULL IDENTITY,
        [DeliveryId] int NOT NULL,
        [ContactName] nvarchar(160) NOT NULL,
        [PhoneNumber] nvarchar(30) NOT NULL,
        [Governorate] nvarchar(80) NOT NULL,
        [City] nvarchar(100) NOT NULL,
        [Street] nvarchar(200) NOT NULL,
        [Building] nvarchar(80) NOT NULL,
        [Unit] nvarchar(80) NULL,
        [PickupNotes] nvarchar(500) NULL,
        [PreferredPickupAt] datetime2 NULL,
        [Latitude] decimal(9,6) NOT NULL,
        [Longitude] decimal(9,6) NOT NULL,
        [Status] nvarchar(30) NOT NULL DEFAULT N'scheduled',
        [UpdatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_PickupDetails] PRIMARY KEY ([PickupDetailsId]),
        CONSTRAINT [FK_PickupDetails_Deliveries_DeliveryId] FOREIGN KEY ([DeliveryId]) REFERENCES [Deliveries] ([DeliveryId]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_AdminSettings_AdminUserId] ON [AdminSettings] ([AdminUserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_AspNetRoleClaims_RoleId] ON [AspNetRoleClaims] ([RoleId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [RoleNameIndex] ON [AspNetRoles] ([NormalizedName]) WHERE [NormalizedName] IS NOT NULL');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_AspNetUserClaims_UserId] ON [AspNetUserClaims] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_AspNetUserLogins_UserId] ON [AspNetUserLogins] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_AspNetUserRoles_RoleId] ON [AspNetUserRoles] ([RoleId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_AuctionReminders_AuctionId] ON [AuctionReminders] ([AuctionId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Auctions_ListingId] ON [Auctions] ([ListingId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Auctions_WinnerUserId] ON [Auctions] ([WinnerUserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Bids_AuctionId] ON [Bids] ([AuctionId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Bids_BidderId] ON [Bids] ([BidderId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Categories_CategoryKey] ON [Categories] ([CategoryKey]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Categories_CategoryName] ON [Categories] ([CategoryName]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Deliveries_OrderId] ON [Deliveries] ([OrderId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Favorites_ListingId] ON [Favorites] ([ListingId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Feedback_UserId] ON [Feedback] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_ListingImages_ListingId] ON [ListingImages] ([ListingId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Listings_CategoryId] ON [Listings] ([CategoryId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Listings_ReviewedByUserId] ON [Listings] ([ReviewedByUserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Listings_SellerId] ON [Listings] ([SellerId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Notifications_AuctionId] ON [Notifications] ([AuctionId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Notifications_ListingId] ON [Notifications] ([ListingId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Notifications_OrderId] ON [Notifications] ([OrderId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Notifications_UserId] ON [Notifications] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Orders_BuyerId] ON [Orders] ([BuyerId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Orders_ListingId] ON [Orders] ([ListingId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Orders_OrderNumber] ON [Orders] ([OrderNumber]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Orders_SellerId] ON [Orders] ([SellerId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_OrderTrackingEvents_OrderId] ON [OrderTrackingEvents] ([OrderId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_OrderTrackingEvents_RecordedByUserId] ON [OrderTrackingEvents] ([RecordedByUserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Payments_OrderId] ON [Payments] ([OrderId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_PickupDetails_DeliveryId] ON [PickupDetails] ([DeliveryId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Reviews_OrderId] ON [Reviews] ([OrderId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_UserPickupAddresses_UserId] ON [UserPickupAddresses] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE INDEX [EmailIndex] ON [Users] ([NormalizedEmail]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Users_Email] ON [Users] ([Email]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [UserNameIndex] ON [Users] ([NormalizedUserName]) WHERE [NormalizedUserName] IS NOT NULL');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_UserSettings_UserId] ON [UserSettings] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119191729_InitialCreate'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261119191729_InitialCreate', N'10.0.0');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204090910_AddDeliveryAddressAndListingViews'
)
BEGIN
    CREATE TABLE [ListingViews] (
        [ListingViewId] bigint NOT NULL IDENTITY,
        [ListingId] int NOT NULL,
        [ViewerUserId] int NULL,
        [ViewedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_ListingViews] PRIMARY KEY ([ListingViewId]),
        CONSTRAINT [FK_ListingViews_Listings_ListingId] FOREIGN KEY ([ListingId]) REFERENCES [Listings] ([ListingId]) ON DELETE CASCADE,
        CONSTRAINT [FK_ListingViews_Users_ViewerUserId] FOREIGN KEY ([ViewerUserId]) REFERENCES [Users] ([UserID]) ON DELETE SET NULL
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204090910_AddDeliveryAddressAndListingViews'
)
BEGIN
    CREATE TABLE [UserDeliveryAddresses] (
        [UserDeliveryAddressId] int NOT NULL IDENTITY,
        [UserId] int NOT NULL,
        [RecipientName] nvarchar(160) NOT NULL,
        [PhoneNumber] nvarchar(30) NOT NULL,
        [Governorate] nvarchar(80) NOT NULL,
        [City] nvarchar(100) NOT NULL,
        [Street] nvarchar(200) NOT NULL,
        [Building] nvarchar(80) NOT NULL,
        [Unit] nvarchar(80) NULL,
        [Notes] nvarchar(max) NULL,
        [Latitude] decimal(9,6) NOT NULL,
        [Longitude] decimal(9,6) NOT NULL,
        [UpdatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_UserDeliveryAddresses] PRIMARY KEY ([UserDeliveryAddressId]),
        CONSTRAINT [FK_UserDeliveryAddresses_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([UserID]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204090910_AddDeliveryAddressAndListingViews'
)
BEGIN
    CREATE INDEX [IX_ListingViews_ListingId_ViewedAt] ON [ListingViews] ([ListingId], [ViewedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204090910_AddDeliveryAddressAndListingViews'
)
BEGIN
    CREATE INDEX [IX_ListingViews_ViewerUserId] ON [ListingViews] ([ViewerUserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204090910_AddDeliveryAddressAndListingViews'
)
BEGIN
    CREATE UNIQUE INDEX [IX_UserDeliveryAddresses_UserId] ON [UserDeliveryAddresses] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204090910_AddDeliveryAddressAndListingViews'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261204090910_AddDeliveryAddressAndListingViews', N'10.0.0');
END;

COMMIT;
GO

