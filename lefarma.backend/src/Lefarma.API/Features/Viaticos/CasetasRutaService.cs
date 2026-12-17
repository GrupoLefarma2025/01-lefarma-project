using System.Globalization;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;

namespace Lefarma.API.Features.Viaticos;

public record CasetaRutaInfo(string Nombre, string Carretera, double KmDesdeOrigen, double TarifaAuto, string Direccion);

public static class EstadosCasetasRuta
{
    public const string Disponible = "disponible";
    public const string DestinoNoSoportado = "destino_no_soportado";
    public const string ProveedorNoDisponible = "proveedor_no_disponible";
    public const string RespuestaInvalida = "respuesta_invalida";
}

public record ResultadoCasetasRuta(
    string Estado,
    IReadOnlyList<CasetaRutaInfo> Casetas,
    double? KmTotal,
    string? TiempoTotal,
    double? PeajeTotal,
    string Fuente,
    string? PoblacionOrigen = null,
    string? PoblacionDestino = null);

public static class CasetasRutaService
{
    private const string Base = "https://app.sct.gob.mx/sibuac_internet/ControllerUI";
    private const string VehiculoAuto = "2";
    private const string Fuente = "SCT · Rutas Punto a Punto";

    private static readonly Dictionary<string, string> AliasEstado = new(StringComparer.Ordinal)
    {
        ["ciudad de mexico"] = "distrito federal",
        ["cdmx"] = "distrito federal",
        ["mexico city"] = "distrito federal",
    };

    private static readonly SemaphoreSlim Semaforo = new(1, 1);
    private static readonly TimeSpan EsperaMaximaTurno = TimeSpan.FromSeconds(40);
    private static readonly TimeSpan TiempoPorIntento = TimeSpan.FromSeconds(15);
    private const int Intentos = 2;
    private const string CentroCdmx = "ciudad de mexico";

    public static async Task<ResultadoCasetasRuta> ConsultarAsync(
        HttpClient http,
        IReadOnlyList<string> poblacionesOrigen,
        string origenEstado,
        IReadOnlyList<string> poblacionesDestino,
        string destinoEstado,
        CancellationToken ct)
    {
        if (poblacionesOrigen.Count == 0 || poblacionesDestino.Count == 0)
            return SinOficial(EstadosCasetasRuta.DestinoNoSoportado);

        if (!await Semaforo.WaitAsync(EsperaMaximaTurno, ct))
        {
            Serilog.Log.Warning("SCT: se agotó la espera de turno {Origen} → {Destino}",
                poblacionesOrigen[0], poblacionesDestino[0]);
            return SinOficial(EstadosCasetasRuta.ProveedorNoDisponible);
        }
        try
        {
            for (var intento = 1; intento <= Intentos; intento++)
            {
                using var limite = CancellationTokenSource.CreateLinkedTokenSource(ct);
                limite.CancelAfter(TiempoPorIntento);
                try
                {
                    return await ConsultarInternoAsync(
                        http, poblacionesOrigen, origenEstado, poblacionesDestino, destinoEstado, limite.Token);
                }
                catch (OperationCanceledException) when (ct.IsCancellationRequested)
                {
                    throw;
                }
                catch (Exception ex)
                {
                    Serilog.Log.Warning("SCT: intento {Intento} sin respuesta {Origen} → {Destino}: {Tipo} {Error}",
                        intento, poblacionesOrigen[0], poblacionesDestino[0], ex.GetType().Name, ex.Message);
                }
            }
            return SinOficial(EstadosCasetasRuta.ProveedorNoDisponible);
        }
        finally
        {
            Semaforo.Release();
        }
    }

    private static async Task<ResultadoCasetasRuta> ConsultarInternoAsync(
        HttpClient http,
        IReadOnlyList<string> poblacionesOrigen,
        string origenEstado,
        IReadOnlyList<string> poblacionesDestino,
        string destinoEstado,
        CancellationToken ct)
    {
        var html = await GetAsync(http, $"{Base}?action=cmdEscogeRuta", ct);
        var estados = Opciones(html, "edoOrigen");
        if (estados.Count == 0)
        {
            Serilog.Log.Warning("SCT: catálogo inicial sin estados interpretables");
            return SinOficial(EstadosCasetasRuta.RespuestaInvalida);
        }

        var idEstadoOrigen = ResolverEstado(estados, origenEstado);
        var idEstadoDestino = ResolverEstado(estados, destinoEstado);
        if (idEstadoOrigen is null || idEstadoDestino is null)
        {
            Serilog.Log.Warning("SCT: no se resolvió el estado ({Origen} / {Destino})", origenEstado, destinoEstado);
            return SinOficial(EstadosCasetasRuta.DestinoNoSoportado);
        }

        var conCiudades = await PostAsync(http, Accion(html, "cmdEscogeRuta"), new Dictionary<string, string>
        {
            ["tipo"] = "1",
            ["edoOrigen"] = idEstadoOrigen,
            ["edoDestino"] = idEstadoDestino,
            ["ciudadOrigen"] = "",
            ["ciudadDestino"] = "",
            ["vehiculos"] = "",
            ["puntosIntermedios"] = "null",
            ["red"] = "simplificada",
            ["calculaRendimiento"] = "null",
        }, ct);

        var ciudadesOrigen = Opciones(conCiudades, "ciudadOrigen");
        var ciudadesDestino = Opciones(conCiudades, "ciudadDestino");
        if (ciudadesOrigen.Count == 0 && ciudadesDestino.Count == 0)
        {
            Serilog.Log.Warning("SCT: catálogo de ciudades vacío o no interpretable");
            return SinOficial(EstadosCasetasRuta.RespuestaInvalida);
        }

        var ciudadOrigen = ResolverCiudad(ciudadesOrigen, poblacionesOrigen);
        var ciudadDestino = ResolverCiudad(ciudadesDestino, poblacionesDestino);
        if (ciudadOrigen is null || ciudadDestino is null)
        {
            Serilog.Log.Warning("SCT: no se resolvió la ciudad ({Origen} / {Destino})",
                poblacionesOrigen[0], poblacionesDestino[0]);
            return SinOficial(EstadosCasetasRuta.DestinoNoSoportado);
        }
        if (idEstadoOrigen == idEstadoDestino && ciudadOrigen.Value.Valor == ciudadDestino.Value.Valor)
            return new ResultadoCasetasRuta(EstadosCasetasRuta.Disponible, [], null, null, 0, Fuente,
                ciudadOrigen.Value.Texto, ciudadDestino.Value.Texto);

        var resultado = await PostAsync(http, Accion(conCiudades, "cmdSolRutas"), new Dictionary<string, string>
        {
            ["tipo"] = "1",
            ["edoOrigen"] = idEstadoOrigen,
            ["edoDestino"] = idEstadoDestino,
            ["ciudadOrigen"] = ciudadOrigen.Value.Valor,
            ["ciudadDestino"] = ciudadDestino.Value.Valor,
            ["vehiculos"] = VehiculoAuto,
            ["puntosIntermedios"] = "null",
            ["red"] = "simplificada",
            ["calculaRendimiento"] = "null",
            ["cmdEnviar"] = "Consultar",
        }, ct);

        return ParsearRuta(resultado) with
        {
            PoblacionOrigen = ciudadOrigen.Value.Texto,
            PoblacionDestino = ciudadDestino.Value.Texto,
        };
    }

private static async Task<string> GetAsync(HttpClient http, string url, CancellationToken ct)
    {
        using var req = new HttpRequestMessage(HttpMethod.Get, url);
        req.Headers.UserAgent.ParseAdd("GrupoLefarmaViaticos/1.0 (soporte@lefarma.com)");
        using var res = await http.SendAsync(req, ct);
        res.EnsureSuccessStatusCode();
        return await res.Content.ReadAsStringAsync(ct);
    }

    private static async Task<string> PostAsync(HttpClient http, string url, Dictionary<string, string> data, CancellationToken ct)
    {
        using var req = new HttpRequestMessage(HttpMethod.Post, url)
        {
            Content = new FormUrlEncodedContent(data),
        };
        req.Headers.UserAgent.ParseAdd("GrupoLefarmaViaticos/1.0 (soporte@lefarma.com)");
        using var res = await http.SendAsync(req, ct);
        res.EnsureSuccessStatusCode();
        return await res.Content.ReadAsStringAsync(ct);
    }

    private static string Accion(string html, string accion)
    {
        var m = Regex.Match(html, "<form name=\"frmConsulta\"[^>]*action=\"([^\"]+)\"");
        if (!m.Success) return $"{Base}?action={accion}";
        var url = m.Groups[1].Value;
        if (!url.Contains(accion, StringComparison.Ordinal))
            url = url.Replace("cmdSolRutas", accion, StringComparison.Ordinal);
        if (!url.StartsWith("http", StringComparison.OrdinalIgnoreCase))
            url = "https://app.sct.gob.mx" + url;
        return url;
    }

private static List<(string Valor, string Texto)> Opciones(string html, string nombre)
    {
        var m = Regex.Match(html, $"<select name=\"{Regex.Escape(nombre)}\"[^>]*>(.*?)</select>", RegexOptions.Singleline);
        if (!m.Success) return [];
        var lista = new List<(string, string)>();
        foreach (Match o in Regex.Matches(m.Groups[1].Value, "<option value=\"([^\"]*)\"[^>]*>([^<>]*)", RegexOptions.Singleline))
        {
            var texto = Limpiar(o.Groups[2].Value);
            if (texto.Length > 0) lista.Add((o.Groups[1].Value.Trim(), texto));
        }
        return lista;
    }

    private static string Limpiar(string valor)
    {
        var texto = WebUtility.HtmlDecode(valor).Replace('\u00a0', ' ').Replace("\r", " ").Replace("\n", " ");
        return string.Join(' ', texto.Split(' ', StringSplitOptions.RemoveEmptyEntries));
    }

    private static string Normalizar(string valor)
    {
        var texto = Limpiar(valor).ToLowerInvariant().Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(texto.Length);
        foreach (var c in texto)
        {
            if (char.GetUnicodeCategory(c) == UnicodeCategory.NonSpacingMark) continue;
            if (char.IsLetterOrDigit(c)) sb.Append(c);
            else if (c == ' ') sb.Append(' ');
        }
        var plano = sb.ToString().Trim();
        plano = Regex.Replace(plano, @"\bcd\b", "ciudad");
        plano = Regex.Replace(plano, @"\s+", " ");
        return plano;
    }

    private static string? ResolverEstado(List<(string Valor, string Texto)> estados, string estado)
    {
        var objetivo = Normalizar(estado);
        if (objetivo.Length == 0) return null;
        if (AliasEstado.TryGetValue(objetivo, out var alias))
        {
            var porAlias = estados.FirstOrDefault(e => Normalizar(e.Texto) == alias);
            if (porAlias.Valor is not null) return porAlias.Valor;
        }
        var exacto = estados.FirstOrDefault(e => Normalizar(e.Texto) == objetivo);
        if (exacto.Valor is not null) return exacto.Valor;
        var parcial = estados.FirstOrDefault(e => Normalizar(e.Texto).Contains(objetivo, StringComparison.Ordinal));
        return parcial.Valor;
    }

    internal static (string Valor, string Texto)? ResolverCiudad(
        List<(string Valor, string Texto)> ciudades, IReadOnlyList<string> poblaciones)
    {
        for (var i = 0; i < poblaciones.Count; i++)
        {
            var buscada = Normalizar(poblaciones[i]);
            if (buscada.Length == 0) continue;
            var encontrada = Buscar(t => t == buscada)
                ?? Buscar(t => Nucleo(t) == Nucleo(buscada))
                ?? Buscar(t => EmpiezaCon(t, buscada) || EmpiezaCon(buscada, t))
                ?? (i == 0 ? Buscar(t => ContienePalabras(t, buscada) || ContienePalabras(buscada, t)) : null);
            if (encontrada is not null) return encontrada;
        }
        return Buscar(t => EmpiezaCon(t, CentroCdmx));

        (string Valor, string Texto)? Buscar(Func<string, bool> coincide) =>
            ciudades
                .Where(c => c.Valor.Length > 0 && c.Valor != "0" && coincide(Normalizar(c.Texto)))
                .OrderByDescending(c => c.Texto.Length)
                .Select(c => ((string Valor, string Texto)?)c)
                .FirstOrDefault();
    }

    private static bool EmpiezaCon(string texto, string inicio) =>
        $"{texto} ".StartsWith($"{inicio} ", StringComparison.Ordinal);

    private static bool ContienePalabras(string texto, string palabras) =>
        $" {texto} ".Contains($" {palabras} ", StringComparison.Ordinal);

    private static string Nucleo(string texto)
    {
        var t = Regex.Replace(texto, @"\(.*?\)", " ");
        t = Regex.Replace(t, @"^(ciudad|c|cd|san|santa|el|la|los|las)\s+", "");
        return Regex.Replace(t, @"\s+", " ").Trim();
    }

    internal static ResultadoCasetasRuta ParsearRuta(string html)
    {
        foreach (Match tabla in Regex.Matches(html, "<table[^>]*>(.*?)</table>", RegexOptions.Singleline))
        {
            var contenido = tabla.Groups[1].Value;
            if (!contenido.Contains("Caseta o puente", StringComparison.OrdinalIgnoreCase)) continue;

            var filas = new List<List<string>>();
            foreach (Match fila in Regex.Matches(contenido, "(?s)<tr[^>]*>(.*?)</tr>"))
            {
                var celdas = ExpandirCeldas(fila);
                if (celdas.Count > 0) filas.Add(celdas);
            }

            var idxEncabezado = filas.FindIndex(f =>
                f.Any(c => c.Contains("Caseta o puente", StringComparison.OrdinalIgnoreCase))
                && f.Any(c => c.Contains("Carretera", StringComparison.OrdinalIgnoreCase)));
            if (idxEncabezado < 0) continue;

            var encabezado = filas[idxEncabezado];
            var colCarretera = encabezado.FindIndex(c => c.Contains("Carretera", StringComparison.OrdinalIgnoreCase));
            var colKm = encabezado.FindIndex(c => c.Contains("Long", StringComparison.OrdinalIgnoreCase));
            var colTiempo = encabezado.FindIndex(c => c.Contains("Tiempo", StringComparison.OrdinalIgnoreCase));
            var colCaseta = encabezado.FindIndex(c => c.Contains("Caseta o puente", StringComparison.OrdinalIgnoreCase));
            var colAuto = encabezado.FindIndex(c =>
                c.Contains("Autom", StringComparison.OrdinalIgnoreCase)
                && !c.Contains("remolque", StringComparison.OrdinalIgnoreCase)
                && !c.Contains("Pick", StringComparison.OrdinalIgnoreCase));
            if (colCarretera < 0 || colKm < 0 || colTiempo < 0 || colCaseta < 0 || colAuto < 0)
                return Invalida("encabezado de ruta incompleto");

            var casetas = new List<CasetaRutaInfo>();
            var kmAcumulado = 0d;
            var ultimaColumna = Math.Max(colAuto, Math.Max(colCaseta, Math.Max(colKm, colTiempo)));
            foreach (var fila in filas.Skip(idxEncabezado + 1))
            {
                if (fila.All(string.IsNullOrWhiteSpace)) continue;
                if (fila.Count <= ultimaColumna) return Invalida("fila con columnas insuficientes");

                if (fila.Any(c => c.StartsWith("Totales", StringComparison.OrdinalIgnoreCase)))
                {
                    if (!TryNumero(fila[colKm], out var kmTotal) || kmTotal < 0)
                        return Invalida($"distancia total inválida: {fila[colKm]}");
                    if (!TryNumero(fila[colAuto], out var peajeTotal) || peajeTotal < 0)
                        return Invalida($"peaje total inválido: {fila[colAuto]}");
                    var tiempoTotal = fila[colTiempo];
                    if (!Regex.IsMatch(tiempoTotal, @"^\d{1,3}:\d{2}$"))
                        return Invalida($"tiempo total inválido: {tiempoTotal}");
                    return new ResultadoCasetasRuta(
                        EstadosCasetasRuta.Disponible,
                        casetas,
                        kmTotal,
                        tiempoTotal,
                        peajeTotal,
                        Fuente);
                }

                if (!TryNumero(fila[colKm], out var largo) || largo < 0)
                    return Invalida($"longitud de tramo inválida: {fila[colKm]}");
                kmAcumulado += largo;
                var plaza = fila[colCaseta];
                if (plaza.Length == 0) continue;
                if (!TryNumero(fila[colAuto], out var tarifa) || tarifa < 0)
                    return Invalida($"tarifa inválida para {plaza}: {fila[colAuto]}");

                var tramo = fila[0];
                var carretera = fila[colCarretera];
                var direccion = tramo.Length > 0 ? $"{tramo} · {carretera}".Trim(' ', '·') : carretera;
                casetas.Add(new CasetaRutaInfo(plaza, carretera, Math.Round(kmAcumulado, 1), tarifa, direccion));
            }

            return Invalida("tabla de ruta sin fila de totales");
        }

        return Invalida("no se encontró una tabla de ruta interpretable");
    }

    private static List<string> ExpandirCeldas(Match fila)
    {
        var celdas = new List<string>();
        foreach (Match celda in Regex.Matches(fila.Groups[1].Value, "(?s)<t[dh]([^>]*)>(.*?)</t[dh]>"))
        {
            var atributos = celda.Groups[1].Value;
            var colspanMatch = Regex.Match(atributos, "(?:^|\\s)colspan\\s*=\\s*[\\\"']?(\\d+)", RegexOptions.IgnoreCase);
            var colspan = colspanMatch.Success && int.TryParse(colspanMatch.Groups[1].Value, out var n) && n > 0 ? n : 1;
            celdas.Add(Limpiar(Regex.Replace(celda.Groups[2].Value, "<[^>]+>", " ")));
            for (var i = 1; i < colspan; i++) celdas.Add(string.Empty);
        }
        return celdas;
    }

    private static bool TryNumero(string texto, out double valor)
    {
        valor = 0;
        var limpio = Limpiar(texto)
            .Replace("$", string.Empty, StringComparison.Ordinal)
            .Replace("MXN", string.Empty, StringComparison.OrdinalIgnoreCase)
            .Replace("km", string.Empty, StringComparison.OrdinalIgnoreCase)
            .Replace(" ", string.Empty, StringComparison.Ordinal);
        if (limpio.Length == 0) return false;

        var coma = limpio.LastIndexOf(',');
        var punto = limpio.LastIndexOf('.');
        if (coma >= 0 && punto >= 0)
        {
            limpio = coma > punto
                ? limpio.Replace(".", string.Empty, StringComparison.Ordinal).Replace(',', '.')
                : limpio.Replace(",", string.Empty, StringComparison.Ordinal);
        }
        else if (coma >= 0)
        {
            var partes = limpio.Split(',');
            var miles = partes.Length > 2 || (partes.Length == 2 && partes[1].Length == 3);
            limpio = miles ? string.Join(string.Empty, partes) : string.Join(".", partes);
        }
        else if (punto >= 0 && limpio.Count(c => c == '.') > 1)
        {
            limpio = limpio.Replace(".", string.Empty, StringComparison.Ordinal);
        }

        return double.TryParse(limpio, NumberStyles.Number, CultureInfo.InvariantCulture, out valor)
            && double.IsFinite(valor);
    }

    private static ResultadoCasetasRuta Invalida(string detalle)
    {
        Serilog.Log.Warning("SCT: respuesta inválida: {Detalle}", detalle);
        return SinOficial(EstadosCasetasRuta.RespuestaInvalida);
    }

    private static ResultadoCasetasRuta SinOficial(string estado) =>
        new(estado, [], null, null, null, string.Empty);
}
