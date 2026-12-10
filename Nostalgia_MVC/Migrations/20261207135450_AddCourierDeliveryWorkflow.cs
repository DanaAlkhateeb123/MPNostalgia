using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Nostalgia_MVC.Migrations
{
    /// <inheritdoc />
    public partial class AddCourierDeliveryWorkflow : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "CourierArrivedAt",
                table: "PickupDetails",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "VerificationCodeAttempts",
                table: "PickupDetails",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<DateTime>(
                name: "VerificationCodeExpiresAt",
                table: "PickupDetails",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "VerificationCodeHash",
                table: "PickupDetails",
                type: "nvarchar(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "VerificationCodeLockedUntil",
                table: "PickupDetails",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "VerificationCodeProtected",
                table: "PickupDetails",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "VerificationCodeSalt",
                table: "PickupDetails",
                type: "nvarchar(32)",
                maxLength: 32,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "VerifiedAt",
                table: "PickupDetails",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "AcceptedAt",
                table: "Deliveries",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "AssignedAt",
                table: "Deliveries",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "BuyerConfirmedAt",
                table: "Deliveries",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "CourierId",
                table: "Deliveries",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "DeliveredAt",
                table: "Deliveries",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "OutForDeliveryAt",
                table: "Deliveries",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "PickedUpAt",
                table: "Deliveries",
                type: "datetime2",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "CourierProfiles",
                columns: table => new
                {
                    UserId = table.Column<int>(type: "int", nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    Availability = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false, defaultValue: "Offline"),
                    TransportMethod = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: true),
                    HomeLatitude = table.Column<decimal>(type: "decimal(9,6)", precision: 9, scale: 6, nullable: true),
                    HomeLongitude = table.Column<decimal>(type: "decimal(9,6)", precision: 9, scale: 6, nullable: true),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CourierProfiles", x => x.UserId);
                    table.ForeignKey(
                        name: "FK_CourierProfiles_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "UserID",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "DeliveryAssignmentOffers",
                columns: table => new
                {
                    OfferId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    DeliveryId = table.Column<int>(type: "int", nullable: false),
                    CourierId = table.Column<int>(type: "int", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    OfferedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    ExpiresAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    RespondedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    ExpiredAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DeliveryAssignmentOffers", x => x.OfferId);
                    table.ForeignKey(
                        name: "FK_DeliveryAssignmentOffers_Deliveries_DeliveryId",
                        column: x => x.DeliveryId,
                        principalTable: "Deliveries",
                        principalColumn: "DeliveryId",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_DeliveryAssignmentOffers_Users_CourierId",
                        column: x => x.CourierId,
                        principalTable: "Users",
                        principalColumn: "UserID",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Deliveries_CourierId_Status",
                table: "Deliveries",
                columns: new[] { "CourierId", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_DeliveryAssignmentOffers_CourierId_Status_ExpiresAt",
                table: "DeliveryAssignmentOffers",
                columns: new[] { "CourierId", "Status", "ExpiresAt" });

            migrationBuilder.CreateIndex(
                name: "IX_DeliveryAssignmentOffers_DeliveryId",
                table: "DeliveryAssignmentOffers",
                column: "DeliveryId",
                unique: true,
                filter: "[Status] = N'Pending'");

            migrationBuilder.AddForeignKey(
                name: "FK_Deliveries_Users_CourierId",
                table: "Deliveries",
                column: "CourierId",
                principalTable: "Users",
                principalColumn: "UserID",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Deliveries_Users_CourierId",
                table: "Deliveries");

            migrationBuilder.DropTable(
                name: "CourierProfiles");

            migrationBuilder.DropTable(
                name: "DeliveryAssignmentOffers");

            migrationBuilder.DropIndex(
                name: "IX_Deliveries_CourierId_Status",
                table: "Deliveries");

            migrationBuilder.DropColumn(
                name: "CourierArrivedAt",
                table: "PickupDetails");

            migrationBuilder.DropColumn(
                name: "VerificationCodeAttempts",
                table: "PickupDetails");

            migrationBuilder.DropColumn(
                name: "VerificationCodeExpiresAt",
                table: "PickupDetails");

            migrationBuilder.DropColumn(
                name: "VerificationCodeHash",
                table: "PickupDetails");

            migrationBuilder.DropColumn(
                name: "VerificationCodeLockedUntil",
                table: "PickupDetails");

            migrationBuilder.DropColumn(
                name: "VerificationCodeProtected",
                table: "PickupDetails");

            migrationBuilder.DropColumn(
                name: "VerificationCodeSalt",
                table: "PickupDetails");

            migrationBuilder.DropColumn(
                name: "VerifiedAt",
                table: "PickupDetails");

            migrationBuilder.DropColumn(
                name: "AcceptedAt",
                table: "Deliveries");

            migrationBuilder.DropColumn(
                name: "AssignedAt",
                table: "Deliveries");

            migrationBuilder.DropColumn(
                name: "BuyerConfirmedAt",
                table: "Deliveries");

            migrationBuilder.DropColumn(
                name: "CourierId",
                table: "Deliveries");

            migrationBuilder.DropColumn(
                name: "DeliveredAt",
                table: "Deliveries");

            migrationBuilder.DropColumn(
                name: "OutForDeliveryAt",
                table: "Deliveries");

            migrationBuilder.DropColumn(
                name: "PickedUpAt",
                table: "Deliveries");
        }
    }
}
