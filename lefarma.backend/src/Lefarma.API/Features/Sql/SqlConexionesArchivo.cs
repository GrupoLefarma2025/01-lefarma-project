using System.Security.Cryptography;
using System.Text.Json;
using ErrorOr;
using Lefarma.API.Domain.Entities.Sql;
using Lefarma.API.Features.Archivos.Settings;
using Lefarma.API.Infrastructure.Files;
using Microsoft.Extensions.Options;

namespace Lefarma.API.Features.Sql;

public sealed class SqlConexionesContenido
{
    public long SiguienteId { get; set; } = 1;

    public List<SqlConexion> Conexiones { get; set; } = new();

    public Dictionary<string, string> ColoresProyecto { get; set; } = new();

    public long TomarId() => SiguienteId++;

    public string? ColorDe(string? proyecto)
        => proyecto is null ? null : ColoresProyecto.GetValueOrDefault(ClaveProyecto(proyecto));

    public void AsignarColor(string proyecto, string? color)
    {
        if (color is null)
        {
            ColoresProyecto.Remove(ClaveProyecto(proyecto));
            return;
        }

        ColoresProyecto[ClaveProyecto(proyecto)] = color;
    }

    public static string ClaveProyecto(string proyecto) => proyecto.Trim().ToLowerInvariant();
}

public sealed class SqlConexionesArchivo
{
    private const string NombreLogico = "conexiones";
    private const string NombreLogicoTemporal = "conexiones-nuevo";

    private readonly SemaphoreSlim _candado = new(1, 1);
    private readonly IFileCipher _cifrador;
    private readonly string _directorio;
    private SqlConexionesContenido? _contenido;

    public SqlConexionesArchivo(
        IOptions<ArchivosSettings> archivosSettings,
        IHostEnvironment environment,
        IFileCipher cifrador)
    {
        _directorio = Path.GetFullPath(Path.Combine(environment.ContentRootPath, archivosSettings.Value.PrivatePath, "sql"));
        Ruta = Path.Combine(_directorio, NombreLogico + ".enc");
        _cifrador = cifrador;
    }

    public string Ruta { get; }

    public async Task<List<SqlConexion>> ListarAsync(CancellationToken ct = default)
        => (await LeerAsync(ct)).Conexiones;

    public async Task<SqlConexionesContenido> LeerAsync(CancellationToken ct = default)
    {
        await _candado.WaitAsync(ct);
        try
        {
            return Clonar(await CargarAsync(ct));
        }
        finally
        {
            _candado.Release();
        }
    }

    public async Task<SqlConexion?> ObtenerAsync(long idConexion, CancellationToken ct = default)
        => (await ListarAsync(ct)).FirstOrDefault(c => c.IdConexion == idConexion);

    public async Task<ErrorOr<T>> ModificarAsync<T>(
        Func<SqlConexionesContenido, ErrorOr<T>> cambio,
        CancellationToken ct = default)
    {
        await _candado.WaitAsync(ct);
        try
        {
            var copia = Clonar(await CargarAsync(ct));
            var resultado = cambio(copia);
            if (resultado.IsError)
            {
                return resultado;
            }

            await GuardarAsync(copia);
            _contenido = copia;
            return resultado;
        }
        finally
        {
            _candado.Release();
        }
    }

    private async Task<SqlConexionesContenido> CargarAsync(CancellationToken ct)
    {
        if (_contenido is not null)
        {
            return _contenido;
        }

        byte[]? json;
        try
        {
            json = await _cifrador.ReadDecryptedAsync(_directorio, NombreLogico, ct);
        }
        catch (Exception ex) when (ex is InvalidDataException or CryptographicException)
        {
            throw new InvalidOperationException(
                $"No se pudo descifrar el archivo de conexiones SQL '{Ruta}'. Verifique que ArchivosSettings:EncryptionKey sea la misma con la que se creó.",
                ex);
        }

        _contenido = json is null
            ? new SqlConexionesContenido()
            : JsonSerializer.Deserialize<SqlConexionesContenido>(json) ?? new SqlConexionesContenido();
        return _contenido;
    }

    private async Task GuardarAsync(SqlConexionesContenido contenido)
    {
        using var plano = new MemoryStream(JsonSerializer.SerializeToUtf8Bytes(contenido));
        var temporal = await _cifrador.SaveEncryptedAsync(plano, _directorio, NombreLogicoTemporal, CancellationToken.None);

        if (File.Exists(Ruta))
        {
            File.Replace(temporal, Ruta, Ruta + ".bak");
        }
        else
        {
            File.Move(temporal, Ruta);
        }
    }

    private static SqlConexionesContenido Clonar(SqlConexionesContenido contenido)
        => JsonSerializer.Deserialize<SqlConexionesContenido>(JsonSerializer.Serialize(contenido))!;
}
