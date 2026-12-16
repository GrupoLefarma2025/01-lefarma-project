using System.Text.RegularExpressions;
using ErrorOr;
using Lefarma.API.Domain.Entities.Sql;
using Lefarma.API.Features.Sql.DTOs;
using Lefarma.API.Shared.Errors;

namespace Lefarma.API.Features.Sql;

public sealed partial class SqlConexionesService : ISqlConexionesService
{
    private static readonly HashSet<string> Ambientes =
        new(StringComparer.OrdinalIgnoreCase) { "Produccion", "Desarrollo", "Pruebas" };

    private readonly SqlConexionesArchivo _archivo;
    private readonly ISqlBovedaService _boveda;
    private readonly ILogger<SqlConexionesService> _logger;

    public SqlConexionesService(
        SqlConexionesArchivo archivo,
        ISqlBovedaService boveda,
        ILogger<SqlConexionesService> logger)
    {
        _archivo = archivo;
        _boveda = boveda;
        _logger = logger;
    }

    public async Task<ErrorOr<List<SqlConexionResponse>>> ListarAsync(bool? activo, CancellationToken ct = default)
    {
        var contenido = await _archivo.LeerAsync(ct);

        return contenido.Conexiones
            .Where(c => !activo.HasValue || c.Activo == activo.Value)
            .OrderBy(c => c.EsProductivo ? 0 : 1)
            .ThenBy(c => c.Nombre, StringComparer.OrdinalIgnoreCase)
            .Select(c => Mapear(c, contenido))
            .ToList();
    }

    public async Task<ErrorOr<SqlConexionResponse>> ObtenerAsync(long id, CancellationToken ct = default)
    {
        var contenido = await _archivo.LeerAsync(ct);
        var conexion = contenido.Conexiones.FirstOrDefault(c => c.IdConexion == id);
        if (conexion is null)
        {
            return CommonErrors.NotFound("SqlConexion", id.ToString());
        }

        return Mapear(conexion, contenido);
    }

    public Task<ErrorOr<SqlConexionResponse>> CrearAsync(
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
            return Task.FromResult<ErrorOr<SqlConexionResponse>>(error.Value);
        }

        return _archivo.ModificarAsync<SqlConexionResponse>(contenido =>
        {
            if (NombreOcupado(contenido, nombre, idExcluido: null))
            {
                return CommonErrors.AlreadyExists("SqlConexion", "nombre", nombre);
            }

            var ahora = DateTime.UtcNow;
            var entidad = new SqlConexion
            {
                IdConexion = contenido.TomarId(),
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
            contenido.Conexiones.Add(entidad);

            return Mapear(entidad, contenido);
        }, ct);
    }

    public Task<ErrorOr<SqlConexionResponse>> ActualizarAsync(
        long id,
        ActualizarConexionRequest request,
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

        return _archivo.ModificarAsync<SqlConexionResponse>(contenido =>
        {
            var entidad = contenido.Conexiones.FirstOrDefault(c => c.IdConexion == id);
            if (entidad is null)
            {
                return CommonErrors.NotFound("SqlConexion", id.ToString());
            }

            if (error is not null)
            {
                return error.Value;
            }

            if (NombreOcupado(contenido, nombre, idExcluido: id))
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

            return Mapear(entidad, contenido);
        }, ct);
    }

    public Task<ErrorOr<SqlConexionResponse>> CambiarEstadoAsync(
        long id,
        bool activo,
        int? idUsuario,
        CancellationToken ct = default)
        => _archivo.ModificarAsync<SqlConexionResponse>(contenido =>
        {
            var entidad = contenido.Conexiones.FirstOrDefault(c => c.IdConexion == id);
            if (entidad is null)
            {
                return CommonErrors.NotFound("SqlConexion", id.ToString());
            }

            entidad.Activo = activo;
            entidad.FechaModificacion = DateTime.UtcNow;
            entidad.IdUsuarioModificacion = idUsuario;

            return Mapear(entidad, contenido);
        }, ct);

    public async Task<ErrorOr<bool>> CambiarColorProyectoAsync(
        CambiarColorProyectoRequest request,
        CancellationToken ct = default)
    {
        var proyecto = (request.Proyecto ?? string.Empty).Trim();
        if (proyecto.Length == 0)
        {
            return CommonErrors.Validation("proyecto", "El proyecto es obligatorio.");
        }

        var color = string.IsNullOrWhiteSpace(request.Color) ? null : request.Color.Trim().ToLowerInvariant();
        if (color is not null && !ColorHexRegex().IsMatch(color))
        {
            return CommonErrors.Validation("color", "El color debe tener formato hexadecimal #rrggbb.");
        }

        return await _archivo.ModificarAsync<bool>(contenido =>
        {
            var clave = SqlConexionesContenido.ClaveProyecto(proyecto);
            if (!contenido.Conexiones.Any(c => c.Proyecto is not null && SqlConexionesContenido.ClaveProyecto(c.Proyecto) == clave))
            {
                return CommonErrors.NotFound("Proyecto", proyecto);
            }

            contenido.AsignarColor(proyecto, color);
            return true;
        }, ct);
    }

    public async Task<ErrorOr<bool>> EliminarAsync(
        long id,
        int? idUsuario,
        CancellationToken ct = default)
    {
        string? nombre = null;
        var resultado = await _archivo.ModificarAsync<bool>(contenido =>
        {
            var entidad = contenido.Conexiones.FirstOrDefault(c => c.IdConexion == id);
            if (entidad is null)
            {
                return CommonErrors.NotFound("SqlConexion", id.ToString());
            }

            nombre = entidad.Nombre;
            contenido.Conexiones.Remove(entidad);
            return true;
        }, ct);

        if (!resultado.IsError)
        {
            _logger.LogInformation(
                "Conexión SQL {Conexion} eliminada por el usuario {IdUsuario}.",
                nombre,
                idUsuario);
        }

        return resultado;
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
        var accion = "actualizada";
        string? nombreConexion = null;

        var resultado = await _archivo.ModificarAsync<SqlConexionResponse>(contenido =>
        {
            var conexion = contenido.Conexiones.FirstOrDefault(c => c.IdConexion == idConexion);
            if (conexion is null)
            {
                return CommonErrors.NotFound("SqlConexion", idConexion.ToString());
            }

            var acceso = conexion.Accesos.FirstOrDefault(a => a.Tipo == tipoNormalizado);
            if (acceso is null && string.IsNullOrEmpty(contrasena))
            {
                return CommonErrors.Validation("contrasena", "La contraseña es obligatoria para capturar una credencial nueva.");
            }

            var ahora = DateTime.UtcNow;
            if (acceso is null)
            {
                accion = "capturada";
                conexion.Accesos.Add(new SqlAcceso
                {
                    IdConexion = idConexion,
                    Tipo = tipoNormalizado,
                    Usuario = usuario,
                    Contrasena = contrasena!,
                    FechaCreacion = ahora,
                    FechaModificacion = ahora,
                    IdUsuarioCreacion = idUsuario,
                    IdUsuarioModificacion = idUsuario
                });
            }
            else
            {
                acceso.Usuario = usuario;
                if (!string.IsNullOrEmpty(contrasena))
                {
                    acceso.Contrasena = contrasena;
                }

                acceso.FechaModificacion = ahora;
                acceso.IdUsuarioModificacion = idUsuario;
            }

            conexion.FechaModificacion = ahora;
            conexion.IdUsuarioModificacion = idUsuario;
            nombreConexion = conexion.Nombre;

            return Mapear(conexion, contenido);
        }, ct);

        if (!resultado.IsError)
        {
            _logger.LogInformation(
                "Credencial {Tipo} {Accion} para la conexión SQL {Conexion}.",
                tipoNormalizado,
                accion,
                nombreConexion);
        }

        return resultado;
    }

    public Task<ErrorOr<SqlConexionResponse>> EliminarCredencialAsync(
        long idConexion,
        string tipo,
        int? idUsuario,
        CancellationToken ct = default)
    {
        var tipoNormalizado = NormalizarTipo(tipo);
        if (tipoNormalizado is null)
        {
            return Task.FromResult<ErrorOr<SqlConexionResponse>>(
                CommonErrors.Validation("tipo", "El tipo de acceso debe ser 'lectura' o 'ejecucion'."));
        }

        return _archivo.ModificarAsync<SqlConexionResponse>(contenido =>
        {
            var conexion = contenido.Conexiones.FirstOrDefault(c => c.IdConexion == idConexion);
            if (conexion is null)
            {
                return CommonErrors.NotFound("SqlConexion", idConexion.ToString());
            }

            if (conexion.Accesos.RemoveAll(a => a.Tipo == tipoNormalizado) > 0)
            {
                conexion.FechaModificacion = DateTime.UtcNow;
                conexion.IdUsuarioModificacion = idUsuario;
            }

            return Mapear(conexion, contenido);
        }, ct);
    }

    private static bool NombreOcupado(SqlConexionesContenido contenido, string nombre, long? idExcluido)
        => contenido.Conexiones.Any(c =>
            c.IdConexion != idExcluido && string.Equals(c.Nombre, nombre, StringComparison.OrdinalIgnoreCase));

    [GeneratedRegex("^#[0-9a-f]{6}$", RegexOptions.CultureInvariant)]
    private static partial Regex ColorHexRegex();

    private SqlConexionResponse Mapear(SqlConexion conexion, SqlConexionesContenido contenido)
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
            ColorProyecto = contenido.ColorDe(conexion.Proyecto),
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

        return new CredencialInfoResponse
        {
            Tipo = tipo,
            TieneCredencial = true,
            UsuarioEnmascarado = _boveda.EnmascararUsuario(acceso.Usuario)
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
            return CommonErrors.Validation("baseDatos", "La base de datos principal es obligatoria.");
        }

        if (baseDatos.Length > 200)
        {
            return CommonErrors.Validation("baseDatos", "La base de datos principal no puede exceder 200 caracteres.");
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
