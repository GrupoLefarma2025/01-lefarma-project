using System.Net;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization;
using ModelContextProtocol;

namespace SqlLefarma.Mcp;

public sealed class ApiLefarma
{
    public const string UrlPruebas = "http://192.168.4.2:5073";

    private static readonly JsonSerializerOptions OpcionesEnvio = new(JsonSerializerDefaults.Web)
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    private static readonly JsonSerializerOptions OpcionesSalida = new()
    {
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping
    };

    private readonly HttpClient _http = new() { Timeout = TimeSpan.FromMinutes(2) };
    private readonly string? _llave;

    public ApiLefarma()
    {
        Url = NormalizarUrl(LeerVariable("SQL_LEFARMA_API_URL") ?? UrlPruebas);
        _llave = LeerVariable("SQL_LEFARMA_API_KEY");
    }

    public string Url { get; }

    public static string Json(JsonNode? nodo) => nodo?.ToJsonString(OpcionesSalida) ?? "null";

    public static string Ruta(string ruta, params (string Nombre, object? Valor)[] parametros)
    {
        var pares = parametros
            .Where(p => p.Valor is not null && !(p.Valor is string texto && string.IsNullOrWhiteSpace(texto)))
            .Select(p => $"{p.Nombre}={Uri.EscapeDataString(Convert.ToString(p.Valor, System.Globalization.CultureInfo.InvariantCulture)!.Trim())}")
            .ToList();
        return pares.Count == 0 ? ruta : $"{ruta}?{string.Join('&', pares)}";
    }

    public Task<JsonNode?> GetAsync(string ruta, CancellationToken ct)
        => EnviarAsync(HttpMethod.Get, ruta, null, false, ct);

    public Task<JsonNode?> GetOpcionalAsync(string ruta, CancellationToken ct)
        => EnviarAsync(HttpMethod.Get, ruta, null, true, ct);

    public Task<JsonNode?> PostAsync(string ruta, object cuerpo, CancellationToken ct)
        => EnviarAsync(HttpMethod.Post, ruta, cuerpo, false, ct);

    public Task<JsonNode?> PutAsync(string ruta, object cuerpo, CancellationToken ct)
        => EnviarAsync(HttpMethod.Put, ruta, cuerpo, false, ct);

    public async Task<long> ResolverConexionAsync(string? conexion, CancellationToken ct)
        => (await ResolverConexionConBaseAsync(conexion, ct)).Id;

    public async Task<(long Id, string BaseDatos)> ResolverConexionConBaseAsync(string? conexion, CancellationToken ct)
    {
        var texto = (conexion ?? string.Empty).Trim();
        if (texto.Length == 0)
        {
            throw new McpException("Indica la conexión por id o por nombre; sql_list_environments las lista.");
        }

        var lista = (await GetAsync("conexiones", ct))?.AsArray().OfType<JsonObject>().ToList() ?? [];
        var esId = long.TryParse(texto, out var id);
        var encontrada = lista.FirstOrDefault(c => esId
            ? c["idConexion"]?.GetValue<long>() == id
            : string.Equals(c["nombre"]?.GetValue<string>(), texto, StringComparison.OrdinalIgnoreCase));

        if (encontrada is null)
        {
            var disponibles = lista.Count == 0
                ? "no hay conexiones activas"
                : string.Join(", ", lista.Select(c => $"{c["idConexion"]} = {c["nombre"]}"));
            throw new McpException($"No existe la conexión «{texto}» ({disponibles}).");
        }

        return (
            encontrada["idConexion"]!.GetValue<long>(),
            encontrada["baseDatos"]?.GetValue<string>() ?? string.Empty);
    }

    public async Task<long> ResolverConsultaAsync(string? consulta, CancellationToken ct)
    {
        var texto = (consulta ?? string.Empty).Trim();
        if (long.TryParse(texto, out var id))
        {
            return id;
        }

        if (texto.Length == 0)
        {
            throw new McpException("Indica la consulta de la bandeja por id o por código (p. ej. 15122026-001).");
        }

        var lista = (await GetAsync(Ruta("bandeja", ("buscar", texto)), ct))?.AsArray().OfType<JsonObject>() ?? [];
        var encontrada = lista.FirstOrDefault(c => string.Equals(c["codigo"]?.GetValue<string>(), texto, StringComparison.OrdinalIgnoreCase))
            ?? throw new McpException($"No hay una consulta con código «{texto}» en tu bandeja.");

        return encontrada["idConsulta"]!.GetValue<long>();
    }

    private async Task<JsonNode?> EnviarAsync(HttpMethod metodo, string ruta, object? cuerpo, bool nuloSiNoExiste, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(_llave))
        {
            throw new McpException("Falta la variable de entorno SQL_LEFARMA_API_KEY: crea tu API key personal en Lefarma → Perfil → Configuración y guárdala ahí.");
        }

        if (!Uri.TryCreate($"{Url}/api/sql-agente/{ruta}", UriKind.Absolute, out var destino))
        {
            throw new McpException($"SQL_LEFARMA_API_URL no es una URL válida: «{Url}».");
        }

        using var peticion = new HttpRequestMessage(metodo, destino);
        peticion.Headers.Add("X-API-Key", _llave);
        if (cuerpo is not null)
        {
            peticion.Content = new StringContent(JsonSerializer.Serialize(cuerpo, cuerpo.GetType(), OpcionesEnvio), Encoding.UTF8, "application/json");
        }

        HttpResponseMessage respuesta;
        try
        {
            respuesta = await _http.SendAsync(peticion, ct);
        }
        catch (HttpRequestException ex)
        {
            throw new McpException($"No se pudo conectar con la API de Lefarma en {Url}: {ex.Message}");
        }
        catch (TaskCanceledException) when (!ct.IsCancellationRequested)
        {
            throw new McpException($"La API de Lefarma en {Url} no respondió en 2 minutos.");
        }

        using (respuesta)
        {
            var texto = await respuesta.Content.ReadAsStringAsync(ct);
            if (respuesta.IsSuccessStatusCode)
            {
                if (string.IsNullOrWhiteSpace(texto))
                {
                    return null;
                }

                try
                {
                    return JsonNode.Parse(texto);
                }
                catch (JsonException)
                {
                    throw new McpException($"La API en {Url} no devolvió JSON en api/sql-agente/{ruta}: la versión publicada no tiene esa ruta o la URL apunta a otro sitio. Revisa SQL_LEFARMA_API_URL.");
                }
            }

            var detalle = LeerError(texto);
            if (nuloSiNoExiste && respuesta.StatusCode == HttpStatusCode.NotFound && detalle is not null)
            {
                return null;
            }

            throw new McpException(respuesta.StatusCode switch
            {
                HttpStatusCode.Unauthorized => $"{detalle ?? "La API rechazó la API key."} Revisa SQL_LEFARMA_API_KEY: puede no existir, estar revocada o haber expirado.",
                HttpStatusCode.Forbidden => "Tu usuario no tiene el permiso que pide esta acción: sql.ver para leer; sql.gestionar para la bandeja y el conocimiento.",
                HttpStatusCode.NotFound when detalle is null => $"La API en {Url} no tiene la ruta api/sql-agente/{ruta}. Revisa SQL_LEFARMA_API_URL o que la versión publicada la incluya.",
                _ when detalle is not null => detalle,
                _ => $"La API respondió {(int)respuesta.StatusCode} {respuesta.StatusCode}."
            });
        }
    }

    private static string? LeerError(string texto)
    {
        if (string.IsNullOrWhiteSpace(texto))
        {
            return null;
        }

        try
        {
            if (JsonNode.Parse(texto) is not JsonObject objeto)
            {
                return null;
            }

            var mensaje = new[] { "error", "message", "title" }
                .Select(campo => objeto[campo] is JsonValue valor && valor.TryGetValue<string>(out var t) ? t : null)
                .FirstOrDefault(t => !string.IsNullOrWhiteSpace(t));

            return objeto["errors"] is JsonObject errores && mensaje is not null
                ? $"{mensaje} {Json(errores)}"
                : mensaje;
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private static string? LeerVariable(string nombre)
    {
        var valor = Environment.GetEnvironmentVariable(nombre);
        if (string.IsNullOrWhiteSpace(valor) && OperatingSystem.IsWindows())
        {
            valor = Environment.GetEnvironmentVariable(nombre, EnvironmentVariableTarget.User);
        }

        return string.IsNullOrWhiteSpace(valor) ? null : valor.Trim();
    }

    private static string NormalizarUrl(string url)
    {
        var limpia = url.Trim().TrimEnd('/');
        return limpia.EndsWith("/api", StringComparison.OrdinalIgnoreCase) ? limpia[..^4] : limpia;
    }
}
