using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Nostalgia_MVC.Migrations
{
    /// <inheritdoc />
    public partial class AddCouponLimit : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "MaxDiscount",
                table: "Coupons",
                type: "decimal(18,2)",
                precision: 18,
                scale: 2,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "MaxDiscount",
                table: "Coupons");
        }
    }
}
