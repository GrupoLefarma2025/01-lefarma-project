using ErrorOr;
using Lefarma.API.Domain.Entities.Sql;
using Lefarma.API.Features.Sql.DTOs;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Shared.Errors;
using Microsoft.EntityFrameworkCore;

namespace Lefarma.API.Features.Sql;

public sealed class SqlConexionesService : ISqlConexionesService
{
    private static readonly HashSet<string> Ambientes =
        new(StringComparer.OrdinalIgnoreCase) { "Produccion", "Desarrollo", "Pruebas" };

    private readonly ApplicationDbContext _context;
    private readonly ISqlBovedaService _boveda;
    private readonly ILogger<SqlConexionesService> _logger;

    public SqlConexionesService(
        ApplicationDbContext context,
        ISqlBovedaService boveda,
        ILogger<SqlConexionesService> logger)
    {
        _context = context;
        _boveda = boveda;
        _logger = logger;
    }

    public async Task<ErrorOr<List<SqlConexionResponse>>> ListarAsync(bool? activo, CancellationToken ct = default)
    {
        var consulta = _context.SqlConexiones
            .AsNoTracking()
            .Include(c => c.Accesos)
            .AsQueryable();

        if (activo.HasValue)
        {
            consulta = consulta.Where(c => c.Activo == activo.Value);
        }

        var conexiones = await consulta
            .OrderBy(c => c.EsProductivo ? 0 : 1)
            .ThenBy(c => c.Nombre)
            .ToListAsync(ct);

        return conexiones.Select(Mapear).ToList();
    }

    public async Task<ErrorOr<SqlConexionResponse>> ObtenerAsync(long id, CancellationToken ct = default)
    {
        var conexion = await _context.SqlConexiones
            .AsNoTracking()
            .Include(c => c.Accesos)
            .FirstOrDefaultAsync(c => c.IdConexion == id, ct);

        if (conexion is null)
        {
            return CommonErrors.NotFound("SqlConexion", id.ToString());
        }

        return Mapear(conexion);
    }

    public async Task<ErrorOr<SqlConexionResponse>> CrearAsync(
        CrearConexionRequest request,
        int? idUsuario,
        CancellationToken ct = default)
    {
        var error = ValidarDatos(
            request.Nombre,
            request.Servidor,
            request.Puerto,
            request.BaseDatos,
            request.Ambiente,
            request.Proyecto,
            out var nombre,
            out var servidor,
            out var baseDatos,
            out var ambiente,
            out var proyecto);
        if (error is not null)
        {
            return error.Value;
        }

        if (await _context.SqlConexiones.AnyAsync(c => c.Nombre == nombre, ct))
        {
            return CommonErrors.AlreadyExists("SqlConexion", "nombre", nombre);
        }

        var ahora = DateTime.UtcNow;
        var entidad = new SqlConexion
        {
            Nombre = nombre,
            Servidor = servidor,
            Puerto = request.Puerto <= 0 ? 1433 : request.Puerto,
            BaseDatos = baseDatos,
            Ambiente = ambiente,
            EsProductivo = request.EsProductivo,
            Proyecto = proyecto,
            Activo = true,
            FechaCreacion = ahora,
            FechaModificacion = ahora,
            IdUsuarioCreacion = idUsuario,
            IdUsuarioModificacion = idUsuario
        };

        _context.SqlConexiones.Add(entidad);

        try
        {
            await _context.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            return CommonErrors.AlreadyExists("SqlConexion", "nombre", nombre);
        }

        return Mapear(entidad);
    }

    public async Task<ErrorOr<SqlConexionResponse>> ActualizarAsync(
        long id,
        ActualizarConexionRequest request,
        int? idUsuario,
        CancellationToken ct = default)
    {
        var entidad = await _context.SqlConexiones
            .Include(c => c.Accesos)
            .FirstOrDefaultAsync(c => c.IdConexion == id, ct);
        if (entidad is null)
        {
            return CommonErrors.NotFound("SqlConexion", id.ToString());
        }

        var error = ValidarDatos(
            request.Nombre,
            request.Servidor,
            request.Puerto,
            request.BaseDatos,
            request.Ambiente,
            request.Proyecto,
            out var nombre,
            out var servidor,
            out var baseDatos,
            out var ambiente,
            out var proyecto);
        if (error is not null)
        {
            return error.Value;
        }

        if (await _context.SqlConexiones.AnyAsync(c => c.IdConexion != id && c.Nombre == nombre, ct))
        {
            return CommonErrors.AlreadyExists("SqlConexion", "nombre", nombre);
        }

        entidad.Nombre = nombre;
        entidad.Servidor = servidor;
        entidad.Puerto = request.Puerto <= 0 ? 1433 : request.Puerto;
        entidad.BaseDatos = baseDatos;
        entidad.Ambiente = ambiente;
        entidad.EsProductivo = request.EsProductivo;
        entidad.Proyecto = proyecto;
        entidad.FechaModificacion = DateTime.UtcNow;
        entidad.IdUsuarioModificacion = idUsuario;

        await _context.SaveChangesAsync(ct);

        return Mapear(entidad);
    }

    public async Task<ErrorOr<SqlConexionResponse>> CambiarEstadoAsync(
        long id,
        bool activo,
        int? idUsuario,
        CancellationToken ct = default)
    {
        var entidad = await _context.SqlConexiones
            .Include(c => c.Accesos)
            .FirstOrDefaultAsync(c => c.IdConexion == id, ct);
        if (entidad is null)
        {
            return CommonErrors.NotFound("SqlConexion", id.ToString());
        }

        entidad.Activo = activo;
        entidad.FechaModificacion = DateTime.UtcNow;
        entidad.IdUsuarioModificacion = idUsuario;

        await _context.SaveChangesAsync(ct);

        return Mapear(entidad);
    }

    public async Task<ErrorOr<SqlConexionResponse>> GuardarCredencialAsync(
        long idConexion,
        string tipo,
        GuardarCredencialRequest request,
        int? idUsuario,
        CancellationToken ct = default)
    {
        var tipoNormalizado = NormalizarTipo(tipo);
        if (tipoNormalizado is null)
        {
            return CommonErrors.Validation("tipo", "El tipo de acceso debe ser 'lectura' o 'ejecucion'.");
        }

        var conexion = await _context.SqlConexiones
            .Include(c => c.Accesos)
            .FirstOrDefaultAsync(c => c.IdConexion == idConexion, ct);
        if (conexion is null)
        {
            return CommonErrors.NotFound("SqlConexion", idConexion.ToString());
        }

        var usuario = (request.Usuario ?? string.Empty).Trim();
        if (usuario.Length == 0)
        {
            return CommonErrors.Validation("usuario", "El usuario SQL es obligatorio.");
        }

        if (usuario.Length > 200)
        {
            return CommonErrors.Validation("usuario", "El usuario SQL no puede exceder 200 caracteres.");
        }

        var contrasena = request.Contrasena;
        var acceso = conexion.Accesos.FirstOrDefault(a => a.Tipo == tipoNormalizado);
        if (acceso is null && string.IsNullOrEmpty(contrasena))
        {
            return CommonErrors.Validation("contrasena", "La contraseña es obligatoria para capturar una credencial nueva.");
        }

        var ahora = DateTime.UtcNow;
        if (acceso is null)
        {
            acceso = new SqlAcceso
            {
                IdConexion = idConexion,
                Tipo = tipoNormalizado,
                UsuarioCifrado = _boveda.Cifrar(usuario),
                ContrasenaCifrada = _boveda.Cifrar(contrasena!),
                FechaCreacion = ahora,
                FechaModificacion = ahora,
                IdUsuarioCreacion = idUsuario,
                IdUsuarioModificacion = idUsuario
            };
            conexion.Accesos.Add(acceso);
        }
        else
        {
            acceso.UsuarioCifrado = _boveda.Cifrar(usuario);
            if (!string.IsNullOrEmpty(contrasena))
            {
                acceso.ContrasenaCifrada = _boveda.Cifrar(contrasena);
            }

            acceso.FechaModificacion = ahora;
            acceso.IdUsuarioModificacion = idUsuario;
        }

        await _context.SaveChangesAsync(ct);

        _logger.LogInformation(
            "Credencial {Tipo} {Accion} para la conexión SQL {Conexion}.",
            tipoNormalizado,
            acceso.FechaCreacion == acceso.FechaModificacion ? "capturada" : "actualizada",
            conexion.Nombre);

        return Mapear(conexion);
    }

    public async Task<ErrorOr<SqlConexionResponse>> EliminarCredencialAsync(
        long idConexion,
        string tipo,
        int? idUsuario,
        CancellationToken ct = default)
    {
        var tipoNormalizado = NormalizarTipo(tipo);
        if (tipoNormalizado is null)
        {
            return CommonErrors.Validation("tipo", "El tipo de acceso debe ser 'lectura' o 'ejecucion'.");
        }

        var conexion = await _context.SqlConexiones
            .Include(c => c.Accesos)
            .FirstOrDefaultAsync(c => c.IdConexion == idConexion, ct);
        if (conexion is null)
        {
            return CommonErrors.NotFound("SqlConexion", idConexion.ToString());
        }

        var acceso = conexion.Accesos.FirstOrDefault(a => a.Tipo == tipoNormalizado);
        if (acceso is not null)
        {
            _context.SqlAccesos.Remove(acceso);
            conexion.FechaModificacion = DateTime.UtcNow;
            conexion.IdUsuarioModificacion = idUsuario;
            await _context.SaveChangesAsync(ct);
        }

        return Mapear(conexion);
    }

    private SqlConexionResponse Mapear(SqlConexion conexion)
        => new()
        {
            IdConexion = conexion.IdConexion,
            Nombre = conexion.Nombre,
            Servidor = conexion.Servidor,
            Puerto = conexion.Puerto,
            BaseDatos = conexion.BaseDatos,
            Ambiente = conexion.Ambiente,
            EsProductivo = conexion.EsProductivo,
            Proyecto = conexion.Proyecto,
            Activo = conexion.Activo,
            AccesoLectura = MapearAcceso(conexion, SqlAcceso.TipoLectura),
            AccesoEjecucion = MapearAcceso(conexion, SqlAcceso.TipoEjecucion),
            FechaCreacion = conexion.FechaCreacion,
            FechaModificacion = conexion.FechaModificacion
        };

    private CredencialInfoResponse? MapearAcceso(SqlConexion conexion, string tipo)
    {
        var acceso = conexion.Accesos.FirstOrDefault(a => a.Tipo == tipo);
        if (acceso is null)
        {
            return null;
        }

        string? enmascarado;
        try
        {
            enmascarado = _boveda.EnmascararUsuario(_boveda.Descifrar(acceso.UsuarioCifrado));
        }
        catch (Exception)
        {
            _logger.LogWarning(
                "No se pudo descifrar el usuario {Tipo} de la conexión {Conexion} para enmascararlo.",
                tipo,
                conexion.Nombre);
            enmascarado = "••••••";
        }

        return new CredencialInfoResponse
        {
            Tipo = tipo,
            TieneCredencial = true,
            UsuarioEnmascarado = enmascarado
        };
    }

    private static string? NormalizarTipo(string? tipo)
    {
        var normalizado = (tipo ?? string.Empty).Trim().ToLowerInvariant();
        return normalizado switch
        {
            SqlAcceso.TipoLectura => SqlAcceso.TipoLectura,
            SqlAcceso.TipoEjecucion => SqlAcceso.TipoEjecucion,
            _ => null
        };
    }

    private static Error? ValidarDatos(
        string? nombreCrudo,
        string? servidorCrudo,
        int puerto,
        string? baseCruda,
        string? ambienteCrudo,
        string? proyectoCrudo,
        out string nombre,
        out string servidor,
        out string baseDatos,
        out string ambiente,
        out string? proyecto)
    {
        nombre = (nombreCrudo ?? string.Empty).Trim();
        servidor = (servidorCrudo ?? string.Empty).Trim();
        baseDatos = (baseCruda ?? string.Empty).Trim();
        ambiente = (ambienteCrudo ?? string.Empty).Trim();
        proyecto = string.IsNullOrWhiteSpace(proyectoCrudo) ? null : proyectoCrudo.Trim();

        if (nombre.Length == 0)
        {
            return CommonErrors.Validation("nombre", "El nombre de la conexión es obligatorio.");
        }

        if (nombre.Length > 200)
        {
            return CommonErrors.Validation("nombre", "El nombre de la conexión no puede exceder 200 caracteres.");
        }

        if (servidor.Length == 0)
        {
            return CommonErrors.Validation("servidor", "El servidor SQL es obligatorio.");
        }

        if (servidor.Length > 255)
        {
            return CommonErrors.Validation("servidor", "El servidor SQL no puede exceder 255 caracteres.");
        }

        if (puerto is < 0 or > 65535)
        {
            return CommonErrors.Validation("puerto", "El puerto debe estar entre 1 y 65535.");
        }

        if (baseDatos.Length == 0)
        {
            return CommonErrors.Validation("baseDatos", "La base de datos es obligatoria.");
        }

        if (baseDatos.Length > 200)
        {
            return CommonErrors.Validation("baseDatos", "La base de datos no puede exceder 200 caracteres.");
        }

        if (!Ambientes.Contains(ambiente))
        {
            return CommonErrors.Validation("ambiente", "El ambiente debe ser Produccion, Desarrollo o Pruebas.");
        }

        if (proyecto is { Length: > 100 })
        {
            return CommonErrors.Validation("proyecto", "El proyecto no puede exceder 100 caracteres.");
        }

        return null;
    }
}
