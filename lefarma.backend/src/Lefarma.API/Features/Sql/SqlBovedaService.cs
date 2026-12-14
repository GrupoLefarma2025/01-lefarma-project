using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Hosting;

namespace Lefarma.API.Features.Sql;

public sealed class SqlBovedaService : ISqlBovedaService
{
    private const string VersionFormato = "v1";
    private static readonly byte[] DatosAsociados = Encoding.UTF8.GetBytes("lefarma-sql-boveda-v1");

    private readonly IConfiguration _configuration;
    private readonly IHostEnvironment _environment;
    private readonly ILogger<SqlBovedaService> _logger;
    private byte[]? _clave;

    public SqlBovedaService(
        IConfiguration configuration,
        IHostEnvironment environment,
        ILogger<SqlBovedaService> logger)
    {
        _configuration = configuration;
        _environment = environment;
        _logger = logger;
    }

    public string Cifrar(string textoPlano)
    {
        var clave = ObtenerClave();
        var nonce = RandomNumberGenerator.GetBytes(12);
        var plano = Encoding.UTF8.GetBytes(textoPlano ?? string.Empty);
        var cifrado = new byte[plano.Length];
        var etiqueta = new byte[16];

        using var aes = new AesGcm(clave, 16);
        aes.Encrypt(nonce, plano, cifrado, etiqueta, DatosAsociados);

        return $"{VersionFormato}.{Convert.ToBase64String(nonce)}.{Convert.ToBase64String(etiqueta)}.{Convert.ToBase64String(cifrado)}";
    }

    public string Descifrar(string valorCifrado)
    {
        var clave = ObtenerClave();
        var partes = (valorCifrado ?? string.Empty).Split('.');
        if (partes.Length != 4 || partes[0] != VersionFormato)
        {
            throw new InvalidOperationException("El valor cifrado de la bóveda SQL tiene un formato desconocido.");
        }

        var nonce = Convert.FromBase64String(partes[1]);
        var etiqueta = Convert.FromBase64String(partes[2]);
        var cifrado = Convert.FromBase64String(partes[3]);
        var plano = new byte[cifrado.Length];

        using var aes = new AesGcm(clave, 16);
        aes.Decrypt(nonce, cifrado, etiqueta, plano, DatosAsociados);

        return Encoding.UTF8.GetString(plano);
    }

    public string EnmascararUsuario(string usuarioPlano)
    {
        var usuario = (usuarioPlano ?? string.Empty).Trim();
        if (usuario.Length <= 3)
        {
            return "***";
        }

        return $"{usuario[..2]}***";
    }

    private byte[] ObtenerClave()
    {
        if (_clave is not null)
        {
            return _clave;
        }

        var configurada = _configuration["SqlBoveda:Clave"];
        if (!string.IsNullOrWhiteSpace(configurada))
        {
            var texto = configurada.Trim();
            try
            {
                var decodificada = Convert.FromBase64String(texto);
                if (decodificada.Length == 32)
                {
                    _clave = decodificada;
                    return _clave;
                }
            }
            catch (FormatException)
            {
            }

            _clave = SHA256.HashData(Encoding.UTF8.GetBytes(texto));
            return _clave;
        }

        if (_environment.IsDevelopment())
        {
            _logger.LogWarning(
                "SqlBoveda:Clave no está configurada; se usa una clave derivada de desarrollo. En producción configure SqlBoveda__Clave con 32 bytes en base64.");
            _clave = SHA256.HashData(Encoding.UTF8.GetBytes("lefarma-dev-sql-boveda-v1"));
            return _clave;
        }

        throw new InvalidOperationException(
            "Falta configurar SqlBoveda__Clave (32 bytes en base64) para cifrar las credenciales SQL. Sin esa clave la bóveda no puede operar.");
    }
}
