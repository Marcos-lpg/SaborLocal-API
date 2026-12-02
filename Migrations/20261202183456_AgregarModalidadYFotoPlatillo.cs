using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SaborLocal.API.Migrations
{
    /// <inheritdoc />
    public partial class AgregarModalidadYFotoPlatillo : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "ImagenUrl",
                table: "Productos",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ModalidadServicio",
                table: "Comercios",
                type: "text",
                nullable: false,
                defaultValue: "");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "ImagenUrl",
                table: "Productos");

            migrationBuilder.DropColumn(
                name: "ModalidadServicio",
                table: "Comercios");
        }
    }
}
