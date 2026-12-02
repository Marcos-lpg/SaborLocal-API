using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SaborLocal.API.Data;
using SaborLocal.API.Models;

namespace SaborLocal.API.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class ProductosController : ControllerBase
    {
        private readonly AppDbContext _context;

        public ProductosController(AppDbContext context)
        {
            _context = context;
        }

        // GET: api/productos (Lista todos los platillos)
        [HttpGet]
        public async Task<ActionResult<IEnumerable<Producto>>> GetProductos()
        {
            return await _context.Productos.ToListAsync();
        }

        // GET: api/productos/comercio/5 (Filtrado por TenantId para la arquitectura multi-tenant)
        [HttpGet("comercio/{tenantId}")]
        public async Task<ActionResult<IEnumerable<Producto>>> GetProductosPorComercio(int tenantId)
        {
            if (tenantId <= 0)
            {
                return Ok(new List<Producto>());
            }

            var productos = await _context.Productos
                .Where(p => p.TenantId == tenantId)
                .OrderByDescending(p => p.Id)
                .ToListAsync();

            return Ok(productos);
        }

        // POST: api/productos (Agrega un nuevo platillo al menú)
        [HttpPost]
        public async Task<ActionResult<Producto>> PostProducto(Producto producto)
        {
            if (producto.TenantId <= 0)
            {
                return BadRequest("El TenantId del comercio es obligatorio.");
            }

            producto.ImagenUrl = string.IsNullOrWhiteSpace(producto.ImagenUrl)
                ? null
                : producto.ImagenUrl.Trim();

            _context.Productos.Add(producto);
            await _context.SaveChangesAsync();

            return CreatedAtAction(nameof(GetProductosPorComercio), new { tenantId = producto.TenantId }, producto);
        }

        // PUT: api/productos/5 (Actualiza nombre, precio, disponibilidad o foto)
        [HttpPut("{id}")]
        public async Task<IActionResult> PutProducto(int id, Producto producto)
        {
            if (id != producto.Id)
            {
                return BadRequest("El ID del producto no coincide.");
            }

            var existente = await _context.Productos.FindAsync(id);
            if (existente == null)
            {
                return NotFound("El producto no existe.");
            }

            existente.Nombre = producto.Nombre;
            existente.Descripcion = producto.Descripcion;
            existente.Precio = producto.Precio;
            existente.Categoria = string.IsNullOrWhiteSpace(producto.Categoria)
                ? existente.Categoria
                : producto.Categoria;
            existente.Disponible = producto.Disponible;

            if (producto.TenantId > 0)
            {
                existente.TenantId = producto.TenantId;
            }

            // Si viene ImagenUrl explícita (incluyendo string vacío para quitarla), se actualiza;
            // si viene null, conserva la que ya estaba en BD.
            if (producto.ImagenUrl != null)
            {
                existente.ImagenUrl = string.IsNullOrWhiteSpace(producto.ImagenUrl)
                    ? null
                    : producto.ImagenUrl.Trim();
            }

            await _context.SaveChangesAsync();

            return Ok(new { mensaje = "Producto actualizado correctamente.", producto = existente });
        }

        // DELETE: api/productos/5 (Elimina platillo del menú)
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteProducto(int id)
        {
            var producto = await _context.Productos.FindAsync(id);
            if (producto == null)
            {
                return NotFound("El producto no existe.");
            }

            _context.Productos.Remove(producto);
            await _context.SaveChangesAsync();

            return Ok(new { mensaje = "Producto eliminado del menú." });
        }
    }
}