using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Nostalgia_MVC.Migrations
{
    /// <inheritdoc />
    public partial class AddEmailOtp : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "CodeAttempts",
                table: "EmailJobs",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<DateTime>(
                name: "CodeConsumedAt",
                table: "EmailJobs",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "CodeExpiresAt",
                table: "EmailJobs",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ProtectedCode",
                table: "EmailJobs",
                type: "nvarchar(max)",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "CodeAttempts",
                table: "EmailJobs");

            migrationBuilder.DropColumn(
                name: "CodeConsumedAt",
                table: "EmailJobs");

            migrationBuilder.DropColumn(
                name: "CodeExpiresAt",
                table: "EmailJobs");

            migrationBuilder.DropColumn(
                name: "ProtectedCode",
                table: "EmailJobs");
        }
    }
}
