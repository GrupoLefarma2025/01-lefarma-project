using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization;
using ModelContextProtocol;

namespace SqlLefarma.Mcp;

public static class Migracion
{
    private const int MaximoLote = 500;
    private const int MaximoCaracteresLote = 2_000_000;
    private const string TodasLasConsultas = "T";
    private const string AceptarSugerida = "sugerida";

    private static readonly JsonSerializerOptions Opciones = new(JsonSerializerDefaults.Web)
    {
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        WriteIndented = true
    };

    public static async Task<int> EjecutarAsync(string[] args)
    {
        Console.OutputEncoding = Encoding.UTF8;
        var ensayo = args.Contains("--ensayo");
        var aplicar = args.Contains("--aplicar");
        if (ensayo == aplicar)
        {
            Console.Error.WriteLine("""
                Uso:
                  sql-lefarma migrar --ensayo  [--origen <carpeta sql-server-query>] [--cola <carpeta de la cola>] [--salida <carpeta>]
                  sql-lefarma migrar --aplicar [--salida <carpeta>]

                --ensayo lee la memoria del MCP sql-server-local, la reorganiza y deja paquete.json, reporte.md y decisiones.json; no sube nada.
                --aplicar sube el paquete del último ensayo a la API (SQL_LEFARMA_API_URL y SQL_LEFARMA_API_KEY). Repetirlo no duplica.
                """);
            return 2;
        }

        var perfil = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        var local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        var origen = Opcion(args, "--origen") ?? Path.Combine(perfil, ".config", "opencode", "mcp", "sql-server-query");
        var cola = Opcion(args, "--cola") ?? Path.Combine(local, "dsh-sql-explorer", "queue");
        var salida = Opcion(args, "--salida") ?? Path.Combine(local, "sql-lefarma", "migracion");
        Directory.CreateDirectory(salida);

        try
        {
            return ensayo ? Ensayar(origen, cola, salida) : await AplicarAsync(salida);
        }
        catch (McpException ex)
        {
            Console.Error.WriteLine(ex.Message);
            return 1;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            Console.Error.WriteLine($"No se pudo leer o escribir un archivo: {ex.Message}");
            return 1;
        }
    }

    private static string? Opcion(string[] args, string nombre)
    {
        var indice = Array.IndexOf(args, nombre);
        return indice >= 0 && indice + 1 < args.Length ? args[indice + 1] : null;
    }

    private static int Ensayar(string origen, string cola, string salida)
    {
        if (!Directory.Exists(origen))
        {
            Console.Error.WriteLine($"No existe la carpeta de origen «{origen}». Indícala con --origen.");
            return 1;
        }

        var paquete = new MigracionLectura(origen, cola).Leer();
        File.WriteAllText(Path.Combine(salida, "paquete.json"), JsonSerializer.Serialize(paquete, Opciones));

        var anteriores = LeerDecisiones(salida);
        var decisiones = new Dictionary<string, string> { ["*"] = anteriores.GetValueOrDefault("*") ?? string.Empty };
        foreach (var conflicto in paquete.Conflictos)
        {
            decisiones[conflicto.Id] = anteriores.GetValueOrDefault(conflicto.Id) ?? string.Empty;
        }

        File.WriteAllText(Path.Combine(salida, "decisiones.json"), JsonSerializer.Serialize(decisiones, Opciones));
        File.WriteAllText(Path.Combine(salida, "reporte.md"), Reporte(paquete, decisiones));

        Console.WriteLine($"Ensayo terminado; no se subió nada. Carpeta: {salida}");
        Console.WriteLine($"  Conocimiento: {paquete.Conocimiento.Count} fichas listas y {paquete.Conflictos.Count(c => c.Clase == "conocimiento")} contradicciones.");
        Console.WriteLine($"  Consultas aprendidas: {paquete.Consultas.Count} listas y {paquete.Conflictos.Count(c => c.Clase == "consulta")} títulos repetidos con SQL distinto.");
        Console.WriteLine($"  Historial: {paquete.Bitacora.Count} eventos.");
        Console.WriteLine($"  Bandeja: {paquete.Bandeja.Count} elementos.");
        Console.WriteLine($"  Avisos: {paquete.Conteos.GetValueOrDefault("avisos")}. Revisa reporte.md y decide en decisiones.json.");
        return 0;
    }

    private static Dictionary<string, string> LeerDecisiones(string salida)
    {
        var ruta = Path.Combine(salida, "decisiones.json");
        if (!File.Exists(ruta))
        {
            return [];
        }

        try
        {
            return JsonSerializer.Deserialize<Dictionary<string, string>>(File.ReadAllText(ruta)) ?? [];
        }
        catch (JsonException ex)
        {
            throw new McpException($"decisiones.json no es JSON válido: {ex.Message}");
        }
    }

    private static string Reporte(Paquete paquete, Dictionary<string, string> decisiones)
    {
        var r = new StringBuilder();
        var conocimientoEnConflicto = paquete.Conflictos.Count(c => c.Clase == "conocimiento");
        var consultasEnConflicto = paquete.Conflictos.Where(c => c.Clase == "consulta").Sum(c => c.Consultas.Count);
        r.AppendLine("# Migración de sql-server-local a sql-lefarma (ensayo)");
        r.AppendLine();
        r.AppendLine($"- Generado: {paquete.Generado:yyyy-MM-dd HH:mm}");
        r.AppendLine($"- Memoria leída: `{paquete.Origen}`");
        r.AppendLine($"- Cola leída: `{paquete.Cola}`");
        r.AppendLine("- No se subió nada. `sql-lefarma migrar --aplicar` sube este paquete a la API de `SQL_LEFARMA_API_URL` con la API key de `SQL_LEFARMA_API_KEY` (el dueño de la llave queda como dueño de lo personal).");
        r.AppendLine();
        r.AppendLine("## Qué se sube y a dónde");
        r.AppendLine();
        r.AppendLine("| Origen (MCP anterior) | Destino en Lefarma | Visibilidad | Elementos |");
        r.AppendLine("|---|---|---|---|");
        foreach (var tipo in paquete.Conocimiento.GroupBy(c => c.Tipo).OrderBy(g => g.Key))
        {
            r.AppendLine($"| wiki: {OrigenConocimiento(tipo.Key)} | Conocimiento (`sql.conocimiento`), tipo `{tipo.Key}` | General | {tipo.Count()} |");
        }

        r.AppendLine($"| wiki: contradicciones de conocimiento | Conocimiento, la opción elegida vigente y las demás como versión «descartada» | General | {conocimientoEnConflicto} por decidir |");
        r.AppendLine($"| wiki: queries | Consultas aprendidas (`sql.consultas_aprendidas`) | Tu perfil | {paquete.Consultas.Count} + {consultasEnConflicto} por decidir |");
        foreach (var tipo in paquete.Bitacora.GroupBy(b => b.Tipo).OrderBy(g => g.Key))
        {
            r.AppendLine($"| .logbook: {OrigenBitacora(tipo.Key)} | Historial (`sql.bitacora`), tipo `{tipo.Key}` | Tu perfil | {tipo.Count()} |");
        }

        r.AppendLine($"| cola local del Explorador | Bandeja (`sql.consultas`) con su estado original; nada se ejecuta | Tu perfil | {paquete.Bandeja.Count} |");
        r.AppendLine();
        r.AppendLine("## Reorganización y conteos");
        r.AppendLine();
        r.AppendLine("| Clave | Cantidad |");
        r.AppendLine("|---|---|");
        foreach (var (clave, cantidad) in paquete.Conteos.OrderBy(c => c.Key, StringComparer.Ordinal))
        {
            r.AppendLine($"| {clave} | {cantidad} |");
        }

        r.AppendLine();
        r.AppendLine("Reglas aplicadas: alias de base unificados (`ArtricenterDev` y `Artricenter_Produccion_Desarrollo` → `Artricenter_ProduccionDev`; `Artricenter_Produccion_Productivo` → `Artricenter_Produccion`); acentos rotos (mojibake) reparados; fichas identificadas por tipo + base + esquema + objeto; consultas con el mismo SQL normalizado fusionadas y luego las que solo cambian valores literales (suma de usos, primera y última fecha, el SQL más reciente); snapshots idénticos descartados; resultados, eventos y snapshots repetidos descartados; eventos del log que ya vienen en otra fuente omitidos.");
        r.AppendLine();
        r.AppendLine("Al repetir `--aplicar`, lo que ya existe se omite (código de bandeja, hash de SQL, hash de historial, hash de cada versión de conocimiento). Un elemento de la cola que cambie de estado después de importarlo no se actualiza.");
        r.AppendLine();

        r.AppendLine($"## Contradicciones por decidir ({paquete.Conflictos.Count})");
        r.AppendLine();
        r.AppendLine("Decide en `decisiones.json`, junto a este reporte. Por contradicción escribe la letra de la opción que queda vigente (en conocimiento, las demás quedan como versión «descartada»), `F` en conocimiento para fusionar todas en una ficha, `T` en consultas para subir todas, o `sugerida`. `\"*\": \"sugerida\"` acepta la sugerida en todas las que dejes vacías. Lo que quede sin decidir no se sube.");
        r.AppendLine();
        foreach (var conflicto in paquete.Conflictos.OrderBy(c => c.Clase).ThenBy(c => c.Clave, StringComparer.OrdinalIgnoreCase))
        {
            var decision = decisiones.GetValueOrDefault(conflicto.Id);
            r.AppendLine($"### {conflicto.Id} · {conflicto.Clase} · {conflicto.Clave}");
            r.AppendLine();
            r.AppendLine($"{conflicto.Motivo} Sugerida: **{conflicto.Sugerida}**{(string.IsNullOrWhiteSpace(decision) ? "." : $". Decisión actual: **{decision}**.")}");
            r.AppendLine();
            if (conflicto.Clase == "conocimiento")
            {
                for (var i = 0; i < conflicto.Conocimiento.Count; i++)
                {
                    var opcion = conflicto.Conocimiento[i];
                    r.AppendLine($"**{MigracionLectura.Letra(i)}** · {opcion.Fecha:yyyy-MM-dd HH:mm} · {opcion.Fuente}");
                    r.AppendLine();
                    r.AppendLine(Bloque(opcion.Contenido, 1500, "markdown"));
                }
            }
            else
            {
                for (var i = 0; i < conflicto.Consultas.Count; i++)
                {
                    var opcion = conflicto.Consultas[i];
                    r.AppendLine($"**{MigracionLectura.Letra(i)}** · usos {opcion.Usos} · último uso {opcion.FechaUltimoUso:yyyy-MM-dd} · {opcion.Fuente}");
                    r.AppendLine();
                    r.AppendLine(Bloque(opcion.Sql, 800, "sql"));
                }
            }
        }

        if (paquete.Avisos.Count > 0)
        {
            r.AppendLine("## Avisos");
            r.AppendLine();
            foreach (var aviso in paquete.Avisos)
            {
                r.AppendLine($"- {aviso}");
            }
        }

        return r.ToString();
    }

    private static string OrigenConocimiento(string tipo) => tipo switch
    {
        "tabla" => "knowledge (notas de tabla)",
        "procedimiento" or "funcion" => "procedures",
        "job" => "jobs",
        "tema" => "topics",
        "referencia" => "references",
        _ => tipo
    };

    private static string OrigenBitacora(string tipo) => tipo switch
    {
        "resultado" => "results",
        "snapshot" => "snapshots y fichas de tabla escaneadas sin snapshot",
        "drift" => "drift",
        "cambio" => "changes y scripts sin aplicar",
        "evento" => "log.md (eventos que no vienen en otra fuente)",
        _ => tipo
    };

    private static string Bloque(string texto, int maximo, string lenguaje)
    {
        var recorte = texto.Length <= maximo ? texto : texto[..maximo] + "\n…";
        var cerca = recorte.Contains("```") ? "~~~~" : "```";
        return $"{cerca}{lenguaje}\n{recorte}\n{cerca}\n";
    }

    private static async Task<int> AplicarAsync(string salida)
    {
        var rutaPaquete = Path.Combine(salida, "paquete.json");
        if (!File.Exists(rutaPaquete))
        {
            Console.Error.WriteLine($"No hay paquete en «{salida}». Corre primero: sql-lefarma migrar --ensayo");
            return 1;
        }

        var paquete = JsonSerializer.Deserialize<Paquete>(File.ReadAllText(rutaPaquete), Opciones)
            ?? throw new McpException("paquete.json está vacío.");
        var decisiones = LeerDecisiones(salida);
        var conocimiento = new List<ConocimientoMig>(paquete.Conocimiento);
        var consultas = new List<ConsultaMig>(paquete.Consultas);
        var sinDecidir = new List<string>();
        foreach (var conflicto in paquete.Conflictos)
        {
            var eleccion = Elegir(conflicto, decisiones);
            if (eleccion is null)
            {
                sinDecidir.Add(conflicto.Id);
            }
            else if (conflicto.Clase == "conocimiento")
            {
                conocimiento.Add(eleccion.Value == Fusionar ? Fusionado(conflicto) : Resolver(conflicto, eleccion.Value));
            }
            else
            {
                consultas.AddRange(eleccion.Value < 0 ? conflicto.Consultas : [conflicto.Consultas[eleccion.Value]]);
            }
        }

        var api = new ApiLefarma();
        var yo = await api.GetAsync("yo", CancellationToken.None);
        Console.WriteLine($"Subiendo a {api.Url} como {yo?["nombre"]} (id {yo?["idUsuario"]}).");
        if (sinDecidir.Count > 0)
        {
            Console.WriteLine($"{sinDecidir.Count} contradicciones sin decidir no se suben: {string.Join(", ", sinDecidir.Take(20))}{(sinDecidir.Count > 20 ? "…" : string.Empty)}");
        }

        var totales = new Dictionary<string, int>();
        var errores = new List<string>();
        await SubirAsync(api, "memoria/importar", "Conocimiento", conocimiento, l => new { conocimiento = l },
            c => c.Contenido.Length + c.Historial.Sum(h => h.Contenido.Length), totales, errores);
        await SubirAsync(api, "memoria/importar", "Consultas", consultas, l => new { consultas = l },
            c => c.Sql.Length + (c.UltimoResultado?.Length ?? 0), totales, errores);
        await SubirAsync(api, "memoria/importar", "Historial", paquete.Bitacora, l => new { bitacora = l },
            b => b.Contenido.Length, totales, errores);
        await SubirAsync(api, "bandeja/importar", "Bandeja", paquete.Bandeja, l => new { consultas = l },
            b => b.Sql.Length + (b.RollbackSql?.Length ?? 0) + b.Versiones.Sum(v => v.SqlTexto.Length + (v.RollbackSql?.Length ?? 0)) + (b.Resultado?.Length ?? 0), totales, errores);

        var resumen = new JsonObject
        {
            ["aplicado"] = DateTimeOffset.Now.ToString("yyyy-MM-ddTHH:mm:sszzz"),
            ["api"] = api.Url,
            ["usuario"] = yo?["nombre"]?.DeepClone(),
            ["enviados"] = new JsonObject
            {
                ["conocimiento"] = conocimiento.Count,
                ["consultas"] = consultas.Count,
                ["bitacora"] = paquete.Bitacora.Count,
                ["bandeja"] = paquete.Bandeja.Count
            },
            ["respuesta"] = JsonSerializer.SerializeToNode(totales),
            ["sinDecidir"] = JsonSerializer.SerializeToNode(sinDecidir),
            ["errores"] = JsonSerializer.SerializeToNode(errores)
        };
        File.WriteAllText(Path.Combine(salida, $"aplicacion-{DateTime.Now:yyyyMMdd-HHmmss}.json"), resumen.ToJsonString(Opciones));

        Console.WriteLine("Totales: " + string.Join(", ", totales.Select(t => $"{t.Key} {t.Value}")));
        Console.WriteLine($"Errores: {errores.Count}{(errores.Count == 0 ? string.Empty : " (detalle en aplicacion-*.json)")}");
        return errores.Count == 0 ? 0 : 3;
    }

    private const int Todas = -1;
    private const int Fusionar = -2;

    private static int? Elegir(ConflictoMig conflicto, Dictionary<string, string> decisiones)
    {
        var decision = (decisiones.GetValueOrDefault(conflicto.Id) ?? string.Empty).Trim();
        if (decision.Length == 0)
        {
            decision = (decisiones.GetValueOrDefault("*") ?? string.Empty).Trim();
        }

        if (decision.Equals(AceptarSugerida, StringComparison.OrdinalIgnoreCase))
        {
            decision = conflicto.Sugerida;
        }

        if (decision.Length == 0)
        {
            return null;
        }

        if (decision.Equals(TodasLasConsultas, StringComparison.OrdinalIgnoreCase) && conflicto.Clase == "consulta")
        {
            return Todas;
        }

        if (decision.Equals(MigracionLectura.Fusion, StringComparison.OrdinalIgnoreCase) && conflicto.Clase == "conocimiento")
        {
            return Fusionar;
        }

        var indice = char.ToUpperInvariant(decision[0]) - 'A';
        if (decision.Length != 1 || indice < 0 || indice >= conflicto.Opciones)
        {
            throw new McpException($"Decisión «{decision}» no válida para {conflicto.Id}: usa una letra entre A y {MigracionLectura.Letra(conflicto.Opciones - 1)}, {(conflicto.Clase == "consulta" ? "T" : "F")} o «sugerida».");
        }

        return indice;
    }

    private static ConocimientoMig Fusionado(ConflictoMig conflicto)
    {
        var principal = conflicto.Conocimiento[0];
        var contenido = new StringBuilder(principal.Contenido.TrimEnd());
        contenido.Append("\n\n## Notas de otras fuentes (fusionadas en la migración)\n");
        foreach (var otra in conflicto.Conocimiento.Skip(1))
        {
            var cuerpo = string.Join('\n', otra.Contenido.Split('\n').SkipWhile(l => l.StartsWith("# ", StringComparison.Ordinal))).Trim();
            contenido.Append($"\n### {otra.Fuente} ({otra.Fecha:yyyy-MM-dd})\n\n{cuerpo.Replace("\n## ", "\n#### ")}\n");
        }

        return new ConocimientoMig
        {
            Tipo = principal.Tipo,
            BaseDatos = principal.BaseDatos,
            Esquema = principal.Esquema,
            Objeto = principal.Objeto,
            Titulo = principal.Titulo,
            Contenido = contenido.ToString(),
            Fecha = conflicto.Conocimiento.Max(c => c.Fecha),
            Fuente = string.Join(", ", conflicto.Conocimiento.Select(c => c.Fuente)),
            Historial = conflicto.Conocimiento
                .Select(o => new VersionMig
                {
                    Titulo = o.Titulo,
                    Contenido = o.Contenido,
                    Fecha = o.Fecha,
                    Nota = $"Fuente original fusionada en la migración ({conflicto.Id}): {o.Fuente}"
                })
                .ToList()
        };
    }

    private static ConocimientoMig Resolver(ConflictoMig conflicto, int indice)
    {
        var elegida = conflicto.Conocimiento[indice];
        elegida.Historial = conflicto.Conocimiento
            .Where((_, i) => i != indice)
            .Select(o => new VersionMig
            {
                Titulo = o.Titulo,
                Contenido = o.Contenido,
                Fecha = o.Fecha,
                Origen = "descartada",
                Nota = $"Descartada en la migración ({conflicto.Id}). Fuente: {o.Fuente}"
            })
            .ToList();
        return elegida;
    }

    private static async Task SubirAsync<T>(
        ApiLefarma api,
        string ruta,
        string nombre,
        List<T> elementos,
        Func<List<T>, object> cuerpo,
        Func<T, int> tamano,
        Dictionary<string, int> totales,
        List<string> errores)
    {
        var numero = 0;
        foreach (var lote in Lotes(elementos, tamano))
        {
            numero++;
            var respuesta = await api.PostAsync(ruta, cuerpo(lote), CancellationToken.None) as JsonObject;
            var resumen = new List<string>();
            foreach (var (campo, valor) in respuesta ?? new JsonObject())
            {
                if (valor is JsonValue numeroValor && numeroValor.TryGetValue<int>(out var cantidad))
                {
                    totales[campo] = totales.GetValueOrDefault(campo) + cantidad;
                    if (cantidad > 0)
                    {
                        resumen.Add($"{campo} {cantidad}");
                    }
                }
                else if (valor is JsonArray lista)
                {
                    errores.AddRange(lista.Select(e => $"{nombre}: {e}"));
                    if (lista.Count > 0)
                    {
                        resumen.Add($"errores {lista.Count}");
                    }
                }
            }

            Console.WriteLine($"  {nombre} lote {numero} ({lote.Count}): {(resumen.Count == 0 ? "sin cambios" : string.Join(", ", resumen))}");
        }
    }

    private static IEnumerable<List<T>> Lotes<T>(List<T> elementos, Func<T, int> tamano)
    {
        var lote = new List<T>();
        var suma = 0;
        foreach (var elemento in elementos)
        {
            var peso = tamano(elemento);
            if (lote.Count > 0 && (lote.Count >= MaximoLote || suma + peso > MaximoCaracteresLote))
            {
                yield return lote;
                lote = [];
                suma = 0;
            }

            lote.Add(elemento);
            suma += peso;
        }

        if (lote.Count > 0)
        {
            yield return lote;
        }
    }
}
