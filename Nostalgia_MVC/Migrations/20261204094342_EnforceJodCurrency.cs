using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Nostalgia_MVC.Migrations
{
    /// <inheritdoc />
    public partial class EnforceJodCurrency : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddCheckConstraint(
                name: "CK_Payments_CurrencyJOD",
                table: "Payments",
                sql: "[CurrencyCode] = N'JOD'");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Orders_CurrencyJOD",
                table: "Orders",
                sql: "[CurrencyCode] = N'JOD'");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Listings_CurrencyJOD",
                table: "Listings",
                sql: "[CurrencyCode] = N'JOD'");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Auctions_CurrencyJOD",
                table: "Auctions",
                sql: "[CurrencyCode] = N'JOD'");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Payments_CurrencyJOD",
                table: "Payments");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Orders_CurrencyJOD",
                table: "Orders");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Listings_CurrencyJOD",
                table: "Listings");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Auctions_CurrencyJOD",
                table: "Auctions");
        }
    }
}
