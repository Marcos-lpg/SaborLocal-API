using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SaborLocal.API.Migrations
{
    /// <inheritdoc />
    public partial class AgregarDatosComercio : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Banco",
                table: "Comercios",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "NumeroCuenta",
                table: "Comercios",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Titular",
                table: "Comercios",
                type: "text",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Banco",
                table: "Comercios");

            migrationBuilder.DropColumn(
                name: "NumeroCuenta",
                table: "Comercios");

            migrationBuilder.DropColumn(
                name: "Titular",
                table: "Comercios");
        }
    }
}
