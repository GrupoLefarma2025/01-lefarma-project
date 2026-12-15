using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace SqlLefarma.Mcp;

public sealed partial class MigracionLectura(string origen, string cola)
{
    private const int MaximoContenidoBitacora = 20000;

    private static readonly TimeSpan HoraMexico = TimeSpan.FromHours(-6);

    private static readonly UTF8Encoding Utf8Estricto = new(false, true);

    private static readonly Dictionary<char, byte> Bytes1252 = CrearMapa1252();

    private static readonly Dictionary<string, string> Alias = new(StringComparer.OrdinalIgnoreCase)
    {
        ["ArtricenterDev"] = "Artricenter_ProduccionDev",
        ["Artricenter_Produccion_Desarrollo"] = "Artricenter_ProduccionDev",
        ["Artricenter_Produccion_Productivo"] = "Artricenter_Produccion"
    };

    private static readonly HashSet<string> EtiquetasGenericas = new(StringComparer.OrdinalIgnoreCase) { "mcp", "sql-server", "consulta" };

    private static readonly HashSet<string> EventosCubiertosLogbook = new(StringComparer.OrdinalIgnoreCase) { "query", "scan", "drift" };

    private static readonly HashSet<string> EventosCubiertosWiki = new(StringComparer.OrdinalIgnoreCase) { "query" };

    private readonly Paquete _paquete = new();
    private readonly Dictionary<string, HashSet<string>> _esquemas = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, string> _titulosConsulta = new(StringComparer.OrdinalIgnoreCase);

    private string Wiki => Path.Combine(origen, "scripts", "query-wiki");

    private string Logbook => Path.Combine(origen, ".logbook");

    public Paquete Leer()
    {
        _paquete.Generado = DateTimeOffset.Now;
        _paquete.Origen = origen;
        _paquete.Cola = cola;

        LeerEsquemas();
        var conocimiento = new List<ConocimientoMig>();
        conocimiento.AddRange(LeerNotasDeTabla());
        conocimiento.AddRange(LeerRutinas());
        conocimiento.AddRange(LeerJobs());
        conocimiento.AddRange(LeerDocumentos(Path.Combine(Wiki, "topics"), "tema"));
        conocimiento.AddRange(LeerDocumentos(Path.Combine(origen, "references"), "referencia"));
        conocimiento.AddRange(LeerDocumentos(Path.Combine(origen, "scripts", "references"), "referencia"));
        ReorganizarConocimiento(conocimiento);

        ReorganizarConsultas(LeerConsultas());

        var bitacora = new List<BitacoraMig>();
        bitacora.AddRange(LeerResultados());
        bitacora.AddRange(LeerSnapshots());
        bitacora.AddRange(LeerDrift());
        bitacora.AddRange(LeerCambios());
        bitacora.AddRange(LeerLog(Path.Combine(Logbook, "log.md"), EventosCubiertosLogbook, "logbook"));
        bitacora.AddRange(LeerLog(Path.Combine(Wiki, "log.md"), EventosCubiertosWiki, "wiki"));
        ReorganizarBitacora(bitacora);

        _paquete.Bandeja = LeerBandeja();
        Contar("bandeja.elementos", _paquete.Bandeja.Count);
        return _paquete;
    }

    public static string NormalizarSql(string sql)
        => Espacios().Replace(ComentarioBloque().Replace(ComentarioLinea().Replace(sql, " "), " "), " ")
            .Trim().TrimEnd(';').Trim().ToLowerInvariant();

    public static string Hash(string texto)
        => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(texto))).ToLowerInvariant();

    public static string Reparar(string texto)
    {
        for (var pasada = 0; pasada < 3; pasada++)
        {
            if (texto.IndexOfAny(['Ã', 'Â', 'â', 'Ä', 'Å']) < 0)
            {
                return texto;
            }

            var reparado = RepararPasada(texto);
            if (reparado == texto)
            {
                return texto;
            }

            texto = reparado;
        }

        return texto;
    }

    private static string RepararPasada(string texto)
    {
        var salida = new StringBuilder(texto.Length);
        var i = 0;
        while (i < texto.Length)
        {
            if (Bytes1252.TryGetValue(texto[i], out var inicio) && inicio is >= 0xC2 and <= 0xF4)
            {
                var largo = inicio >= 0xF0 ? 4 : inicio >= 0xE0 ? 3 : 2;
                if (i + largo <= texto.Length)
                {
                    var bytes = new byte[largo];
                    bytes[0] = inicio;
                    var valido = true;
                    for (var k = 1; k < largo && valido; k++)
                    {
                        valido = Bytes1252.TryGetValue(texto[i + k], out var siguiente) && siguiente is >= 0x80 and <= 0xBF;
                        bytes[k] = siguiente;
                    }

                    if (valido)
                    {
                        try
                        {
                            salida.Append(Utf8Estricto.GetString(bytes));
                            i += largo;
                            continue;
                        }
                        catch (DecoderFallbackException)
                        {
                        }
                    }
                }
            }

            salida.Append(texto[i]);
            i++;
        }

        return salida.ToString();
    }

    private static Dictionary<char, byte> CrearMapa1252()
    {
        Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
        var cp1252 = Encoding.GetEncoding(1252);
        var mapa = new Dictionary<char, byte>();
        for (var b = 0x80; b <= 0xFF; b++)
        {
            var caracter = cp1252.GetString([(byte)b])[0];
            if (caracter >= 0x80 && caracter != '�')
            {
                mapa.TryAdd(caracter, (byte)b);
            }

            mapa.TryAdd((char)b, (byte)b);
        }

        return mapa;
    }

    private void Contar(string clave, int cantidad = 1)
        => _paquete.Conteos[clave] = _paquete.Conteos.GetValueOrDefault(clave) + cantidad;

    private void Avisar(string texto)
    {
        if (_paquete.Avisos.Count < 200)
        {
            _paquete.Avisos.Add(texto);
        }

        Contar("avisos");
    }

    private string Relativa(string ruta)
    {
        var raiz = ruta.StartsWith(cola, StringComparison.OrdinalIgnoreCase) ? cola : origen;
        return Path.GetRelativePath(raiz, ruta).Replace('\\', '/');
    }

    private string LeerTexto(string ruta)
    {
        var crudo = File.ReadAllText(ruta).Replace("\r\n", "\n").TrimStart('﻿');
        var reparado = Reparar(crudo);
        if (reparado != crudo)
        {
            Contar("reorganizacion.textos_con_mojibake_reparados");
        }

        return reparado;
    }

    private string BaseUnificada(string? baseDatos)
    {
        var texto = (baseDatos ?? string.Empty).Trim();
        if (Alias.TryGetValue(texto, out var unificada))
        {
            Contar($"reorganizacion.alias.{texto}");
            return unificada;
        }

        return texto;
    }

    private static IEnumerable<string> Archivos(string carpeta, string patron, bool recursivo = false)
        => Directory.Exists(carpeta)
            ? Directory.EnumerateFiles(carpeta, patron, recursivo ? SearchOption.AllDirectories : SearchOption.TopDirectoryOnly).Order(StringComparer.OrdinalIgnoreCase).ToList()
            : new List<string>();

    private static IEnumerable<string> Carpetas(string carpeta)
        => Directory.Exists(carpeta)
            ? Directory.EnumerateDirectories(carpeta).Order(StringComparer.OrdinalIgnoreCase).ToList()
            : new List<string>();

    private sealed record Nota(Dictionary<string, List<string>> Campos, string Cuerpo)
    {
        public string? Campo(params string[] nombres)
            => nombres.Select(n => Campos.TryGetValue(n, out var v) && v.Count > 0 ? v[0] : null)
                .FirstOrDefault(v => !string.IsNullOrWhiteSpace(v))?.Trim();

        public List<string> Lista(string nombre)
            => Campos.TryGetValue(nombre, out var v) ? v.Where(x => !string.IsNullOrWhiteSpace(x)).ToList() : [];
    }

    private static Nota Separar(string texto)
    {
        if (!texto.StartsWith("---\n", StringComparison.Ordinal))
        {
            return new Nota(new(StringComparer.OrdinalIgnoreCase), texto.Trim());
        }

        var fin = texto.IndexOf("\n---", 3, StringComparison.Ordinal);
        if (fin < 0)
        {
            return new Nota(new(StringComparer.OrdinalIgnoreCase), texto.Trim());
        }

        var finLinea = texto.IndexOf('\n', fin + 4);
        var cuerpo = finLinea < 0 ? string.Empty : texto[(finLinea + 1)..];
        return new Nota(Campos(texto[4..fin].Split('\n')), cuerpo.Trim());
    }

    private static Dictionary<string, List<string>> Campos(IEnumerable<string> lineas)
    {
        var campos = new Dictionary<string, List<string>>(StringComparer.OrdinalIgnoreCase);
        string? actual = null;
        var actualEsLista = false;
        foreach (var linea in lineas)
        {
            var recortada = linea.TrimStart();
            if (actual is not null && actualEsLista && recortada.StartsWith("- ", StringComparison.Ordinal))
            {
                campos[actual].Add(Desentrecomillar(recortada[2..]));
                continue;
            }

            var par = CampoYaml().Match(linea);
            if (!par.Success)
            {
                continue;
            }

            actual = par.Groups[1].Value;
            var valor = par.Groups[2].Value.Trim();
            actualEsLista = valor.Length == 0;
            campos[actual] = valor.Length == 0
                ? []
                : valor.StartsWith('[') && valor.EndsWith(']')
                    ? valor[1..^1].Split(',').Select(Desentrecomillar).Where(v => v.Length > 0).ToList()
                    : [Desentrecomillar(valor)];
        }

        return campos;
    }

    private static string Desentrecomillar(string valor)
    {
        var texto = valor.Trim();
        if (texto.Length >= 2 && texto[0] == '"' && texto[^1] == '"')
        {
            return texto[1..^1].Replace("\\\"", "\"").Replace("\\\\", "\\");
        }

        if (texto.Length >= 2 && texto[0] == '\'' && texto[^1] == '\'')
        {
            return texto[1..^1].Replace("''", "'");
        }

        return texto;
    }

    private static string? Seccion(string cuerpo, params string[] titulos)
    {
        var lineas = cuerpo.Split('\n');
        var inicio = Array.FindIndex(lineas, l => titulos.Any(t => l.TrimEnd().Equals("## " + t, StringComparison.OrdinalIgnoreCase)));
        if (inicio < 0)
        {
            return null;
        }

        var fin = Array.FindIndex(lineas, inicio + 1, l => l.StartsWith("## ", StringComparison.Ordinal));
        return string.Join('\n', lineas[(inicio + 1)..(fin < 0 ? lineas.Length : fin)]).Trim();
    }

    private static string QuitarSecciones(string cuerpo, params string[] titulos)
    {
        var salida = new List<string>();
        var omitiendo = false;
        foreach (var linea in cuerpo.Split('\n'))
        {
            if (linea.StartsWith("## ", StringComparison.Ordinal))
            {
                omitiendo = titulos.Any(t => linea.TrimEnd().Equals("## " + t, StringComparison.OrdinalIgnoreCase));
            }

            if (!omitiendo)
            {
                salida.Add(linea);
            }
        }

        return string.Join('\n', salida).Trim();
    }

    private static string? PrimerBloque(string? texto)
    {
        if (string.IsNullOrWhiteSpace(texto))
        {
            return null;
        }

        var bloque = BloqueCodigo().Match(texto);
        return bloque.Success ? bloque.Groups[1].Value.Trim() : null;
    }

    private static string? PrimerTitulo(string cuerpo)
        => cuerpo.Split('\n').FirstOrDefault(l => l.StartsWith("# ", StringComparison.Ordinal))?[2..].Trim().Trim('`');

    private static DateTimeOffset? Fecha(string? valor)
    {
        var texto = (valor ?? string.Empty).Trim().Trim('"');
        if (texto.Length == 0)
        {
            return null;
        }

        if (texto.EndsWith('Z') || ZonaHoraria().IsMatch(texto))
        {
            return DateTimeOffset.TryParse(texto, CultureInfo.InvariantCulture, DateTimeStyles.None, out var conZona) ? conZona : null;
        }

        return DateTime.TryParse(texto, CultureInfo.InvariantCulture, DateTimeStyles.None, out var local)
            ? new DateTimeOffset(DateTime.SpecifyKind(local, DateTimeKind.Unspecified), HoraMexico)
            : null;
    }

    private static DateTimeOffset FechaArchivo(string ruta)
        => new(File.GetLastWriteTime(ruta));

    private static DateTimeOffset? FechaDeIdentificador(string texto)
    {
        var marca = MarcaTiempo().Match(texto);
        return marca.Success
            && DateTime.TryParseExact(marca.Groups[1].Value + marca.Groups[2].Value, "yyyyMMddHHmmss", CultureInfo.InvariantCulture, DateTimeStyles.None, out var fecha)
                ? new DateTimeOffset(fecha, HoraMexico)
                : null;
    }

    private static string Recortar(string texto, int maximo)
        => texto.Length <= maximo ? texto : texto[..maximo] + "\n\n… (recortado en la migración)";

    private void LeerEsquemas()
    {
        foreach (var yaml in Archivos(Path.Combine(origen, "scripts", "schema-graph"), "*.yaml", true))
        {
            var campos = Campos(File.ReadLines(yaml).Take(8));
            var tabla = campos.GetValueOrDefault("table")?.FirstOrDefault();
            var esquema = campos.GetValueOrDefault("schema")?.FirstOrDefault();
            var baseDatos = campos.GetValueOrDefault("database")?.FirstOrDefault()
                ?? Path.GetFileName(Path.GetDirectoryName(Path.GetDirectoryName(yaml)));
            if (string.IsNullOrWhiteSpace(tabla) || string.IsNullOrWhiteSpace(esquema))
            {
                continue;
            }

            var clave = $"{BaseSinContar(baseDatos)}|{tabla}";
            if (!_esquemas.TryGetValue(clave, out var conjunto))
            {
                _esquemas[clave] = conjunto = new(StringComparer.OrdinalIgnoreCase);
            }

            conjunto.Add(esquema);
        }
    }

    private static string BaseSinContar(string? baseDatos)
    {
        var texto = (baseDatos ?? string.Empty).Trim();
        return Alias.TryGetValue(texto, out var unificada) ? unificada : texto;
    }

    private (string Esquema, string Objeto) SepararObjeto(string baseDatos, string nombre)
    {
        var limpio = nombre.Trim().Trim('`');
        var partes = limpio.Split('.', 2);
        if (partes.Length == 2 && partes[0].Length > 0 && !limpio.StartsWith('\''))
        {
            return (partes[0].Trim('[', ']'), partes[1].Trim('[', ']'));
        }

        if (_esquemas.TryGetValue($"{baseDatos}|{limpio}", out var conocidos))
        {
            if (conocidos.Count == 1)
            {
                return (conocidos.First(), limpio);
            }

            if (conocidos.Contains("dbo"))
            {
                Contar("reorganizacion.esquema_ambiguo_dbo");
                return ("dbo", limpio);
            }
        }

        Contar("reorganizacion.esquema_supuesto_dbo");
        return ("dbo", limpio);
    }

    private IEnumerable<ConocimientoMig> LeerNotasDeTabla()
    {
        foreach (var ruta in Archivos(Path.Combine(Wiki, "knowledge"), "*.md", true))
        {
            var nota = Separar(LeerTexto(ruta));
            var carpeta = Path.GetFileName(Path.GetDirectoryName(ruta));
            var baseDatos = BaseUnificada(nota.Campo("database") ?? carpeta);
            var (esquema, objeto) = SepararObjeto(baseDatos, nota.Campo("table") ?? Path.GetFileNameWithoutExtension(ruta));
            Contar("leidos.conocimiento.notas_de_tabla");
            yield return new ConocimientoMig
            {
                Tipo = "tabla",
                BaseDatos = baseDatos,
                Esquema = esquema,
                Objeto = objeto,
                Titulo = $"{esquema}.{objeto}",
                Contenido = nota.Cuerpo,
                Fecha = Fecha(nota.Campo("last_updated", "created")) ?? FechaArchivo(ruta),
                Fuente = Relativa(ruta)
            };
        }
    }

    private IEnumerable<ConocimientoMig> LeerRutinas()
    {
        foreach (var ruta in Archivos(Path.Combine(Wiki, "procedures"), "*.md"))
        {
            var nota = Separar(LeerTexto(ruta));
            var titulo = nota.Campo("title") ?? PrimerTitulo(nota.Cuerpo) ?? Path.GetFileNameWithoutExtension(ruta);
            var nombre = PrefijoRutina().Replace(titulo, string.Empty).Trim().Trim('`');
            var baseDatos = BaseUnificada(nota.Campo("database"));
            var (esquema, objeto) = nombre.Contains('.')
                ? SepararObjeto(baseDatos, nombre)
                : (nota.Campo("schema") ?? "dbo", nombre);
            var definicion = PrimerBloque(Seccion(nota.Cuerpo, "Definicion SQL", "Definición SQL", "Definición", "Definicion"));
            var tipo = TipoRutina(definicion, nota.Campo("object_type"), titulo, objeto);
            if (baseDatos.Length == 0)
            {
                Avisar($"Rutina sin base de datos: {Relativa(ruta)}.");
            }

            Contar("leidos.conocimiento.rutinas");
            yield return new ConocimientoMig
            {
                Tipo = tipo,
                BaseDatos = baseDatos,
                Esquema = esquema,
                Objeto = objeto,
                Titulo = $"{(tipo == "funcion" ? "FN" : "SP")}: {esquema}.{objeto}",
                Contenido = nota.Cuerpo,
                Fecha = Fecha(nota.Campo("modified", "created", "last_updated")) ?? FechaArchivo(ruta),
                Fuente = Relativa(ruta)
            };
        }
    }

    private string TipoRutina(string? definicion, string? tipoDeclarado, string titulo, string objeto)
    {
        var declarado = tipoDeclarado?.Contains("function", StringComparison.OrdinalIgnoreCase) == true ? "funcion"
            : tipoDeclarado?.Contains("proc", StringComparison.OrdinalIgnoreCase) == true ? "procedimiento"
            : null;
        var creacion = definicion is null ? null : CreacionRutina().Match(definicion);
        if (creacion is { Success: true })
        {
            var real = creacion.Groups[1].Value.StartsWith("FUNC", StringComparison.OrdinalIgnoreCase) ? "funcion" : "procedimiento";
            if (declarado is not null && declarado != real)
            {
                Contar("reorganizacion.tipo_de_rutina_corregido_por_definicion");
            }

            return real;
        }

        return declarado
            ?? (titulo.StartsWith("FN", StringComparison.OrdinalIgnoreCase) || objeto.StartsWith("fn", StringComparison.OrdinalIgnoreCase)
                ? "funcion"
                : "procedimiento");
    }

    private IEnumerable<ConocimientoMig> LeerJobs()
    {
        foreach (var ruta in Archivos(Path.Combine(Wiki, "jobs"), "*.md"))
        {
            var nota = Separar(LeerTexto(ruta));
            var nombre = PrefijoJob().Replace(nota.Campo("title") ?? PrimerTitulo(nota.Cuerpo) ?? Path.GetFileNameWithoutExtension(ruta), string.Empty).Trim();
            var declarado = nota.Campo("database") ?? string.Empty;
            var servidor = BaseUnificada(declarado.Split('(')[0].Trim());
            Contar("leidos.conocimiento.jobs");
            yield return new ConocimientoMig
            {
                Tipo = "job",
                BaseDatos = "msdb",
                Esquema = servidor,
                Objeto = nombre,
                Titulo = $"JOB: {nombre} (servidor de {servidor})",
                Contenido = nota.Cuerpo,
                Fecha = Fecha(nota.Campo("modified", "created")) ?? FechaArchivo(ruta),
                Fuente = Relativa(ruta)
            };
        }
    }

    private IEnumerable<ConocimientoMig> LeerDocumentos(string carpeta, string tipo)
    {
        foreach (var ruta in Archivos(carpeta, "*.md"))
        {
            var nombre = Path.GetFileNameWithoutExtension(ruta);
            if (nombre.Equals("README", StringComparison.OrdinalIgnoreCase))
            {
                Contar($"omitidos.{tipo}.readme");
                continue;
            }

            var nota = Separar(LeerTexto(ruta));
            Contar($"leidos.conocimiento.{tipo}");
            yield return new ConocimientoMig
            {
                Tipo = tipo,
                BaseDatos = BaseUnificada(nota.Campo("database")),
                Objeto = nombre,
                Titulo = nota.Campo("title") ?? PrimerTitulo(nota.Cuerpo) ?? nombre,
                Contenido = nota.Cuerpo,
                Fecha = Fecha(nota.Campo("last_updated", "updated", "created")) ?? FechaArchivo(ruta),
                Fuente = Relativa(ruta)
            };
        }
    }

    private void ReorganizarConocimiento(List<ConocimientoMig> leidos)
    {
        foreach (var vacio in leidos.Where(c => c.Contenido.Trim().Length == 0))
        {
            Avisar($"Conocimiento vacío omitido: {vacio.Fuente}.");
        }

        foreach (var grupo in leidos.Where(c => c.Contenido.Trim().Length > 0).GroupBy(c => c.Clave))
        {
            var distintos = grupo
                .GroupBy(c => Hash(TextoComparable(c.Contenido)))
                .Select(g =>
                {
                    var reciente = g.OrderByDescending(c => c.Fecha).First();
                    reciente.Fuente = string.Join(", ", g.Select(c => c.Fuente).Distinct());
                    return reciente;
                })
                .OrderByDescending(c => c.Fecha)
                .ThenByDescending(c => c.Contenido.Length)
                .ToList();

            Contar("reorganizacion.conocimiento.duplicados_identicos_fusionados", grupo.Count() - distintos.Count);
            if (distintos.Count == 1)
            {
                _paquete.Conocimiento.Add(distintos[0]);
                continue;
            }

            var contenedora = distintos.FirstOrDefault(d => distintos.All(o => ReferenceEquals(o, d) || TextoComparable(d.Contenido).Contains(TextoComparable(o.Contenido), StringComparison.Ordinal)));
            _paquete.Conflictos.Add(new ConflictoMig
            {
                Id = "C-" + Hash("conocimiento|" + grupo.Key)[..8],
                Clase = "conocimiento",
                Clave = $"{distintos[0].Tipo} {distintos[0].Nombre}",
                Motivo = contenedora is not null
                    ? $"{distintos.Count} textos distintos del mismo objeto; la opción {Letra(distintos.IndexOf(contenedora))} contiene a las demás."
                    : $"{distintos.Count} textos distintos del mismo objeto. F fusiona: la más reciente (A) completa y las demás como notas adicionales.",
                Sugerida = contenedora is not null ? Letra(distintos.IndexOf(contenedora)) : Fusion,
                Conocimiento = distintos
            });
        }

        Contar("paquete.conocimiento", _paquete.Conocimiento.Count);
        Contar("paquete.conflictos.conocimiento", _paquete.Conflictos.Count(c => c.Clase == "conocimiento"));
    }

    public const string Fusion = "F";

    public static string Letra(int indice) => ((char)('A' + indice)).ToString();

    public static int NumeroConsulta(string fuente)
        => NumeroQ().Matches(fuente).Select(m => int.Parse(m.Groups[1].Value, CultureInfo.InvariantCulture)).DefaultIfEmpty(0).Max();

    private static double Parecido(string sqlA, string sqlB)
    {
        var a = Palabra().Matches(Plantilla(sqlA)).Select(m => m.Value).ToHashSet();
        var b = Palabra().Matches(Plantilla(sqlB)).Select(m => m.Value).ToHashSet();
        var union = a.Union(b).Count();
        return union == 0 ? 1 : (double)a.Intersect(b).Count() / union;
    }

    private static string TextoComparable(string texto)
        => Espacios().Replace(texto, " ").Trim();

    private List<ConsultaMig> LeerConsultas()
    {
        var consultas = new List<ConsultaMig>();
        foreach (var ruta in Archivos(Path.Combine(Wiki, "queries"), "Q*.md"))
        {
            var nota = Separar(LeerTexto(ruta));
            var id = nota.Campo("id") ?? Path.GetFileNameWithoutExtension(ruta).Split('-')[0];
            var titulo = nota.Campo("title") ?? PrimerTitulo(nota.Cuerpo) ?? id;
            _titulosConsulta[id] = titulo;
            Contar("leidos.consultas");
            var sql = PrimerBloque(Seccion(nota.Cuerpo, "SQL"));
            if (string.IsNullOrWhiteSpace(sql))
            {
                Contar("omitidos.consultas.sin_sql");
                Avisar($"Consulta sin SQL omitida: {Relativa(ruta)}.");
                continue;
            }

            var baseDatos = BaseUnificada(nota.Campo("database"));
            if (baseDatos.Length == 0)
            {
                Contar("omitidos.consultas.sin_base");
                Avisar($"Consulta sin base de datos omitida: {Relativa(ruta)}.");
                continue;
            }

            var descripcion = DescripcionConsulta(nota.Cuerpo);
            var resultado = Seccion(nota.Cuerpo, "Último resultado", "Ultimo resultado");
            consultas.Add(new ConsultaMig
            {
                BaseDatos = baseDatos,
                Titulo = titulo,
                Proposito = descripcion is null || descripcion.Equals(titulo, StringComparison.OrdinalIgnoreCase) ? null : descripcion,
                Sql = sql,
                Tablas = UnirLista(nota.Lista("tables")),
                Etiquetas = UnirLista(nota.Lista("tags").Where(e => !EtiquetasGenericas.Contains(e))),
                Usos = int.TryParse(nota.Campo("use_count"), out var usos) && usos > 0 ? usos : 1,
                UltimasFilas = int.TryParse(nota.Campo("last_result_rows"), out var filas) ? filas : null,
                UltimoResultado = string.IsNullOrWhiteSpace(resultado) ? null : (PrimerBloque(resultado) ?? resultado),
                FechaPrimerUso = Fecha(nota.Campo("created")) ?? FechaArchivo(ruta),
                FechaUltimoUso = Fecha(nota.Campo("last_used", "created")) ?? FechaArchivo(ruta),
                Fuente = id
            });
        }

        return consultas;
    }

    private static string? DescripcionConsulta(string cuerpo)
    {
        var lineas = cuerpo.Split('\n');
        var inicio = Array.FindIndex(lineas, l => l.StartsWith("# ", StringComparison.Ordinal));
        var fin = Array.FindIndex(lineas, Math.Max(inicio + 1, 0), l => l.StartsWith("## ", StringComparison.Ordinal));
        var texto = string.Join('\n', lineas[(inicio + 1)..(fin < 0 ? lineas.Length : fin)]).Trim();
        return texto.Length == 0 ? null : texto;
    }

    private static string? UnirLista(IEnumerable<string> valores)
    {
        var lista = valores.Select(v => v.Trim()).Where(v => v.Length > 0).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        return lista.Count == 0 ? null : string.Join(", ", lista);
    }

    private static string Plantilla(string sql)
        => Numero().Replace(Literal().Replace(NormalizarSql(sql), "'?'"), "0");

    private void ReorganizarConsultas(List<ConsultaMig> leidas)
    {
        var exactas = Fusionar(leidas, c => $"{c.BaseDatos.ToLowerInvariant()}|{Hash(NormalizarSql(c.Sql))}");
        Contar("reorganizacion.consultas.repetidas_mismo_sql", leidas.Count - exactas.Count);
        var porPlantilla = Fusionar(exactas, c => $"{c.BaseDatos.ToLowerInvariant()}|{Hash(Plantilla(c.Sql))}");
        Contar("reorganizacion.consultas.fusionadas_misma_plantilla", exactas.Count - porPlantilla.Count);

        foreach (var grupo in porPlantilla.GroupBy(c => $"{c.BaseDatos.ToLowerInvariant()}|{TituloComparable(c.Titulo)}"))
        {
            var opciones = grupo.OrderByDescending(c => c.FechaUltimoUso).ThenByDescending(c => NumeroConsulta(c.Fuente)).ToList();
            if (opciones.Count == 1)
            {
                _paquete.Consultas.Add(opciones[0]);
                continue;
            }

            var correcciones = opciones.Skip(1).All(o => Parecido(opciones[0].Sql, o.Sql) >= 0.7);
            _paquete.Conflictos.Add(new ConflictoMig
            {
                Id = "Q-" + Hash("consulta|" + grupo.Key)[..8],
                Clase = "consulta",
                Clave = $"{opciones[0].BaseDatos} · {opciones[0].Titulo}",
                Motivo = correcciones
                    ? $"{opciones.Count} consultas con el mismo título y SQL casi igual: parecen correcciones de la misma; se sugiere la más reciente (A)."
                    : $"{opciones.Count} consultas con el mismo título y SQL distinto: parecen consultas diferentes; se sugiere subir todas (T).",
                Sugerida = correcciones ? "A" : "T",
                Consultas = opciones
            });
        }

        Contar("paquete.consultas", _paquete.Consultas.Count);
        Contar("paquete.conflictos.consultas", _paquete.Conflictos.Count(c => c.Clase == "consulta"));
    }

    private static string TituloComparable(string titulo)
        => Espacios().Replace(titulo.ToLowerInvariant(), " ").Trim().TrimEnd('.', ':', ';');

    private static List<ConsultaMig> Fusionar(List<ConsultaMig> consultas, Func<ConsultaMig, string> clave)
        => consultas
            .GroupBy(clave)
            .Select(g =>
            {
                var orden = g.OrderByDescending(c => c.FechaUltimoUso).ToList();
                var reciente = orden[0];
                var fuentes = orden.SelectMany(c => c.Fuente.Split(", ")).Distinct().ToList();
                return new ConsultaMig
                {
                    BaseDatos = reciente.BaseDatos,
                    Titulo = reciente.Titulo,
                    Proposito = reciente.Proposito ?? orden.Select(c => c.Proposito).FirstOrDefault(p => p is not null),
                    Sql = reciente.Sql,
                    Tablas = UnirLista(orden.SelectMany(c => (c.Tablas ?? string.Empty).Split(", "))),
                    Etiquetas = UnirLista(orden.SelectMany(c => (c.Etiquetas ?? string.Empty).Split(", "))),
                    Usos = orden.Sum(c => c.Usos),
                    UltimasFilas = reciente.UltimasFilas,
                    UltimoResultado = reciente.UltimoResultado ?? orden.Select(c => c.UltimoResultado).FirstOrDefault(r => r is not null),
                    FechaPrimerUso = orden.Min(c => c.FechaPrimerUso),
                    FechaUltimoUso = reciente.FechaUltimoUso,
                    Fuente = string.Join(", ", fuentes),
                    Variantes = orden.Sum(c => c.Variantes)
                };
            })
            .ToList();

    private IEnumerable<BitacoraMig> LeerResultados()
    {
        foreach (var ruta in Archivos(Path.Combine(Logbook, "results"), "*.md"))
        {
            var nota = Separar(LeerTexto(ruta));
            var nombre = Path.GetFileNameWithoutExtension(ruta);
            var id = nota.Campo("id", "qid") ?? nombre;
            var proposito = PropositoResultado().Match(nota.Cuerpo);
            var titulo = proposito.Success
                ? proposito.Groups[1].Value.Trim()
                : nota.Campo("title") ?? _titulosConsulta.GetValueOrDefault(id) ?? nombre;
            var fallo = string.Equals(nota.Campo("success"), "false", StringComparison.OrdinalIgnoreCase);
            Contar("leidos.bitacora.resultados");
            yield return new BitacoraMig
            {
                Tipo = "resultado",
                BaseDatos = NuloSiVacio(BaseUnificada(nota.Campo("database", "db"))),
                Referencia = id,
                Titulo = $"{(fallo ? "Error" : "Resultado")} {id}: {titulo}",
                Contenido = Recortar(QuitarSecciones(nota.Cuerpo, "Circulación", "Circulacion"), MaximoContenidoBitacora),
                FechaEvento = Fecha(nota.Campo("executed_at")) ?? FechaDeIdentificador(nombre) ?? FechaArchivo(ruta)
            };
        }
    }

    private IEnumerable<BitacoraMig> LeerSnapshots()
    {
        var snapshots = new List<(string Clave, string Hash, BitacoraMig Entrada)>();
        foreach (var ruta in Archivos(Path.Combine(Logbook, "snapshots"), "*.md", true))
        {
            var nota = Separar(LeerTexto(ruta));
            Contar("leidos.bitacora.snapshots");
            if (!int.TryParse(nota.Campo("col_count"), out var columnas) || columnas == 0)
            {
                Contar("omitidos.snapshots.sin_columnas");
                continue;
            }

            var baseDatos = BaseUnificada(nota.Campo("db") ?? Path.GetFileName(Path.GetDirectoryName(Path.GetDirectoryName(ruta))));
            var (esquema, objeto) = SepararObjeto(baseDatos, nota.Campo("table") ?? Path.GetFileName(Path.GetDirectoryName(ruta))!);
            var huella = nota.Campo("schema_hash") ?? Hash(nota.Cuerpo)[..12];
            snapshots.Add(($"{baseDatos}|{esquema}.{objeto}".ToLowerInvariant(), huella, new BitacoraMig
            {
                Tipo = "snapshot",
                BaseDatos = baseDatos,
                Objeto = $"{esquema}.{objeto}",
                Referencia = huella,
                Titulo = $"Snapshot {baseDatos}.{esquema}.{objeto} ({columnas} columnas, {nota.Campo("row_count") ?? "?"} filas)",
                Contenido = QuitarSecciones(nota.Cuerpo, "Cross-links", "Circulación", "Circulacion"),
                FechaEvento = Fecha(nota.Campo("scanned_at")) ?? FechaArchivo(ruta)
            }));
        }

        var unicos = snapshots
            .GroupBy(s => s.Clave)
            .SelectMany(g => g.OrderBy(s => s.Entrada.FechaEvento).DistinctBy(s => s.Hash))
            .ToList();
        Contar("reorganizacion.snapshots.identicos_descartados", snapshots.Count - unicos.Count);
        var cubiertas = unicos.Select(s => s.Clave).ToHashSet();

        foreach (var ruta in Archivos(Path.Combine(Wiki, "tables"), "*.md"))
        {
            var nota = Separar(LeerTexto(ruta));
            Contar("leidos.bitacora.fichas_de_tabla_escaneadas");
            var baseDatos = BaseUnificada(nota.Campo("database"));
            var (esquema, objeto) = SepararObjeto(baseDatos, nota.Campo("table") ?? Path.GetFileNameWithoutExtension(ruta));
            var clave = $"{baseDatos}|{esquema}.{objeto}".ToLowerInvariant();
            if (cubiertas.Contains(clave))
            {
                Contar("omitidos.tablas_escaneadas.cubiertas_por_snapshot");
                continue;
            }

            var filasColumnas = (Seccion(nota.Cuerpo, "Columnas") ?? string.Empty).Split('\n').Count(l => l.StartsWith('|')) - 2;
            if (filasColumnas <= 0)
            {
                Contar("omitidos.tablas_escaneadas.sin_columnas");
                continue;
            }

            cubiertas.Add(clave);
            unicos.Add((clave, "tables", new BitacoraMig
            {
                Tipo = "snapshot",
                BaseDatos = baseDatos,
                Objeto = $"{esquema}.{objeto}",
                Referencia = "wiki-tables",
                Titulo = $"Snapshot {baseDatos}.{esquema}.{objeto} ({filasColumnas} columnas, {nota.Campo("row_count") ?? "?"} filas)",
                Contenido = QuitarSecciones(nota.Cuerpo, "Queries relacionadas", "Circulación", "Circulacion"),
                FechaEvento = Fecha(nota.Campo("last_scanned")) ?? FechaArchivo(ruta)
            }));
        }

        return unicos.Select(s => s.Entrada);
    }

    private IEnumerable<BitacoraMig> LeerDrift()
    {
        foreach (var ruta in Archivos(Path.Combine(Logbook, "drift"), "*.md"))
        {
            var nota = Separar(LeerTexto(ruta));
            var baseDatos = BaseUnificada(nota.Campo("db"));
            var (esquema, objeto) = SepararObjeto(baseDatos, nota.Campo("table") ?? string.Empty);
            Contar("leidos.bitacora.drift");
            yield return new BitacoraMig
            {
                Tipo = "drift",
                BaseDatos = NuloSiVacio(baseDatos),
                Objeto = $"{esquema}.{objeto}",
                Referencia = $"{nota.Campo("prev_hash")}>{nota.Campo("new_hash")}",
                Titulo = PrimerTitulo(nota.Cuerpo) ?? Path.GetFileNameWithoutExtension(ruta),
                Contenido = QuitarSecciones(nota.Cuerpo, "Cross-links", "Circulación", "Circulacion", "Acción recomendada", "Accion recomendada"),
                FechaEvento = Fecha(nota.Campo("detected_at")) ?? FechaArchivo(ruta)
            };
        }
    }

    private IEnumerable<BitacoraMig> LeerCambios()
    {
        foreach (var carpeta in Carpetas(Path.Combine(Logbook, "changes")))
        {
            var id = Path.GetFileName(carpeta);
            var resultado = Path.Combine(carpeta, "result.md");
            if (File.Exists(resultado))
            {
                Contar("leidos.bitacora.cambios_aplicados");
                yield return CambioAplicado(id, LeerTexto(resultado));
            }

            foreach (var script in Archivos(carpeta, "*.sql"))
            {
                Contar("leidos.bitacora.scripts_sin_aplicar");
                yield return ScriptSinAplicar(id, script);
            }
        }

        foreach (var script in Archivos(Logbook, "*.sql"))
        {
            Contar("leidos.bitacora.scripts_sin_aplicar");
            yield return ScriptSinAplicar(Path.GetFileNameWithoutExtension(script), script);
        }
    }

    private BitacoraMig CambioAplicado(string id, string texto)
    {
        string? Dato(string nombre)
            => texto.Split('\n').FirstOrDefault(l => l.StartsWith($"- {nombre}:", StringComparison.OrdinalIgnoreCase))?.Split(':', 2)[1].Trim();

        var rutaRollback = Dato("Rollback");
        var lineas = texto.Split('\n').Where(l => !l.StartsWith("- Rollback:", StringComparison.OrdinalIgnoreCase));
        var contenido = string.Join('\n', lineas).Trim();
        if (!string.IsNullOrWhiteSpace(rutaRollback) && File.Exists(rutaRollback))
        {
            contenido += $"\n\n## Rollback\n\n```sql\n{LeerTexto(rutaRollback).Trim()}\n```";
            Contar("reorganizacion.cambios.rollback_incluido");
        }

        var tabla = Dato("Tabla");
        return new BitacoraMig
        {
            Tipo = "cambio",
            BaseDatos = NuloSiVacio(BaseUnificada(Dato("Base"))),
            Objeto = NuloSiVacio(tabla?.Replace("[", string.Empty).Replace("]", string.Empty)),
            Referencia = id,
            Titulo = $"Cambio aplicado {id}: {Dato("Tipo") ?? "sin tipo"}{(tabla is null ? string.Empty : $" en {tabla}")}",
            Contenido = Recortar(contenido, MaximoContenidoBitacora),
            FechaEvento = Fecha(Dato("Aplicado")) ?? FechaDeIdentificador(id)
        };
    }

    private BitacoraMig ScriptSinAplicar(string id, string ruta)
    {
        var sql = LeerTexto(ruta).Trim();
        var uso = UsoBase().Match(sql);
        var comentario = BaseEnComentario().Match(sql);
        return new BitacoraMig
        {
            Tipo = "cambio",
            BaseDatos = uso.Success ? BaseUnificada(uso.Groups[1].Value) : comentario.Success ? BaseUnificada(comentario.Groups[1].Value) : null,
            Referencia = id,
            Titulo = $"Script preparado sin aplicar {id} ({Path.GetFileName(ruta)})",
            Contenido = Recortar($"Script que el MCP anterior dejó preparado y nunca aplicó.\n\n```sql\n{sql}\n```", MaximoContenidoBitacora),
            FechaEvento = FechaDeIdentificador(id) ?? FechaArchivo(ruta)
        };
    }

    private bool EventoCubierto(string tipo, string texto, HashSet<string> cubiertos)
    {
        if (cubiertos.Contains(tipo))
        {
            return true;
        }

        if (tipo is not ("ingest" or "migrate"))
        {
            return false;
        }

        var consulta = ConsultaEnEvento().Match(texto);
        return (consulta.Success && _titulosConsulta.ContainsKey(consulta.Groups[1].Value))
            || (tipo == "migrate" && texto.Contains(" scan ", StringComparison.OrdinalIgnoreCase));
    }

    private IEnumerable<BitacoraMig> LeerLog(string ruta, HashSet<string> cubiertos, string origenLog)
    {
        if (!File.Exists(ruta))
        {
            yield break;
        }

        var lineas = LeerTexto(ruta).Split('\n');
        for (var i = 0; i < lineas.Length; i++)
        {
            var entrada = EntradaLog().Match(lineas[i]);
            if (!entrada.Success)
            {
                continue;
            }

            var detalle = new List<string>();
            while (i + 1 < lineas.Length && !lineas[i + 1].StartsWith("## [", StringComparison.Ordinal))
            {
                detalle.Add(lineas[++i]);
            }

            var tipo = entrada.Groups[2].Value.Trim().ToLowerInvariant();
            var texto = entrada.Groups[3].Value.Trim();
            Contar($"leidos.log_{origenLog}.{tipo}");
            if (EventoCubierto(tipo, texto, cubiertos))
            {
                Contar($"omitidos.log_{origenLog}.ya_cubierto_por_otra_fuente");
                continue;
            }

            var cuerpo = string.Join('\n', detalle).Trim();
            yield return new BitacoraMig
            {
                Tipo = "evento",
                Referencia = $"log-{origenLog}:{tipo}",
                Titulo = $"{tipo}: {texto}",
                Contenido = cuerpo.Length == 0 ? texto : $"{texto}\n\n{cuerpo}",
                FechaEvento = Fecha(entrada.Groups[1].Value.Replace(' ', 'T'))
            };
        }
    }

    private void ReorganizarBitacora(List<BitacoraMig> leidas)
    {
        var unicas = leidas
            .Where(b => b.Contenido.Trim().Length > 0)
            .GroupBy(b => $"{b.Tipo}|{b.BaseDatos}|{b.Objeto}|{b.Referencia}|{TextoComparable(b.Contenido)}".ToLowerInvariant())
            .Select(g => g.OrderBy(b => b.FechaEvento).First())
            .OrderBy(b => b.FechaEvento)
            .ToList();
        Contar("reorganizacion.bitacora.repetidas_descartadas", leidas.Count - unicas.Count);
        _paquete.Bitacora = unicas;
        foreach (var tipo in unicas.GroupBy(b => b.Tipo))
        {
            Contar($"paquete.bitacora.{tipo.Key}", tipo.Count());
        }
    }

    private List<BandejaMig> LeerBandeja()
    {
        var elementos = new List<BandejaMig>();
        foreach (var ruta in Archivos(Path.Combine(cola, "items"), "*.json"))
        {
            JsonObject? item;
            try
            {
                item = JsonNode.Parse(Reparar(File.ReadAllText(ruta).TrimStart('﻿'))) as JsonObject;
            }
            catch (JsonException ex)
            {
                Avisar($"Elemento de la cola ilegible {Relativa(ruta)}: {ex.Message}");
                continue;
            }

            if (item is null)
            {
                continue;
            }

            Contar("leidos.bandeja");
            elementos.Add(ElementoBandeja(item, ruta));
        }

        return elementos;
    }

    private BandejaMig ElementoBandeja(JsonObject item, string ruta)
    {
        string? Texto(JsonNode? nodo, string campo)
            => nodo?[campo] is JsonValue valor && valor.TryGetValue<string>(out var t) && !string.IsNullOrWhiteSpace(t) ? t.Trim() : null;

        var ambiente = Texto(item, "environment") ?? string.Empty;
        var produccion = ambiente.Equals("production", StringComparison.OrdinalIgnoreCase);
        var estadoOriginal = Texto(item, "status") ?? string.Empty;
        var estado = estadoOriginal.ToLowerInvariant() switch
        {
            "pending" => "pendiente",
            "executed" => "ejecutada",
            "error" => "error",
            "archived" => "archivada",
            "cancelled" or "canceled" => "cancelada",
            var otro => otro
        };
        Contar($"bandeja.estado.{estado}");

        var resultado = item["result"] as JsonObject;
        var historial = (item["history"] as JsonArray)?.OfType<JsonObject>().ToList() ?? [];
        var cancelacion = historial.LastOrDefault(h => Texto(h, "action") == "cancelled");
        var notas = new List<string>();
        if (Texto(item, "notes") is { } nota)
        {
            notas.Add(nota);
        }

        if (Texto(item, "sessionTitle") is { } sesion)
        {
            notas.Add($"Sesión: {sesion}");
        }

        var etiquetas = (item["tags"] as JsonArray)?.Select(t => t?.ToString()).Where(t => !string.IsNullOrWhiteSpace(t)).ToList() ?? [];
        if (etiquetas.Count > 0)
        {
            notas.Add($"Etiquetas: {string.Join(", ", etiquetas)}");
        }

        if (Texto(item, "kanbanTaskTitle") is { } tarea)
        {
            notas.Add($"Tarea del tablero: {tarea}");
        }

        if (estado == "pendiente")
        {
            notas.Insert(0, "Importada pendiente del Explorador SQL anterior: antes de ejecutarla aquí confirma allá que no se ejecutó.");
        }

        var sql = Texto(item, "sql") ?? string.Empty;
        var rollback = Texto(item, "rollbackSql");
        var versiones = ((item["versions"] as JsonArray)?.OfType<JsonObject>() ?? [])
            .Where(v => Texto(v, "sql") is not null)
            .OrderBy(v => int.TryParse(v["version"]?.ToString(), out var numeroVersion) ? numeroVersion : 0)
            .Select(v => new VersionBandejaMig
            {
                SqlTexto = Texto(v, "sql")!,
                RollbackSql = Texto(v, "rollbackSql"),
                Mensaje = $"Versión {v["version"]} del MCP anterior ({Texto(v, "actor") ?? "sin autor"}).",
                Fecha = Fecha(Texto(v, "at"))
            })
            .ToList();
        versiones.Add(new VersionBandejaMig
        {
            SqlTexto = sql,
            RollbackSql = rollback,
            Mensaje = $"Versión {item["version"]?.ToString() ?? "1"} vigente al migrar.",
            Fecha = Fecha(Texto(item, "editedAt") ?? Texto(item, "createdAt"))
        });

        var mensajes = historial
            .Select(h => new MensajeBandejaMig
            {
                Texto = $"{Texto(h, "action") ?? "evento"}{(Texto(h, "note") is { } notaEvento ? $": {notaEvento}" : string.Empty)}",
                Autor = Texto(h, "actor") ?? "MCP anterior",
                EsAgente = string.Equals(Texto(h, "actor"), "agent", StringComparison.OrdinalIgnoreCase),
                Fecha = Fecha(Texto(h, "at"))
            })
            .ToList();
        if (Texto(item, "rollbackExecutedAt") is { } rollbackEn)
        {
            mensajes.Add(new MensajeBandejaMig
            {
                Texto = $"Rollback ejecutado por {Texto(item, "rollbackBy") ?? "?"}: {item["rollbackResult"]?.ToJsonString() ?? "sin resultado"}",
                Autor = Texto(item, "rollbackBy") ?? "MCP anterior",
                Fecha = Fecha(rollbackEn)
            });
        }

        return new BandejaMig
        {
            Codigo = Texto(item, "id") ?? Path.GetFileNameWithoutExtension(ruta),
            Nombre = Texto(item, "name") ?? "Consulta importada",
            Resumen = Texto(item, "summary"),
            Sql = sql,
            RollbackSql = rollback,
            SinRollbackMotivo = rollback is null ? Texto(item, "rollbackNotes") ?? "Importada del MCP sql-server-local sin rollback." : null,
            NombreConexion = BaseUnificada(Texto(item, "connection") ?? Texto(item, "database")),
            BaseDatos = BaseUnificada(Texto(item, "database")),
            Ambiente = produccion ? "Produccion" : "Desarrollo",
            EsProductivo = produccion,
            Proyecto = Texto(item, "project"),
            TipoCambio = TipoCambio(Texto(item, "changeType")),
            EsActualizacion = item["isUpdate"] is JsonValue actualizacion && actualizacion.TryGetValue<bool>(out var esActualizacion) && esActualizacion,
            Riesgo = (Texto(item, "risk") ?? string.Empty).ToLowerInvariant() switch
            {
                "low" => "bajo",
                "medium" => "medio",
                "high" => "alto",
                "critical" => "critico",
                _ => null
            },
            Estado = estado,
            Resultado = resultado?.ToJsonString(),
            FilasAfectadas = resultado?["rowsAffected"] is JsonValue filas && filas.TryGetValue<int>(out var filasAfectadas) ? filasAfectadas : null,
            Solicitante = Texto(item, "createdBy"),
            SesionId = Texto(item, "sessionId"),
            NotasEjecucion = notas.Count == 0 ? null : string.Join("\n\n", notas),
            MotivoCancelacion = cancelacion is null ? null : Texto(cancelacion, "note") ?? "Cancelada en el MCP anterior.",
            NotaArchivo = Texto(item, "archiveNote"),
            FechaCreacion = Fecha(Texto(item, "createdAt")),
            FechaModificacion = Fecha(Texto(item, "updatedAt")),
            FechaEjecucion = Fecha(Texto(item, "executedAt")),
            Versiones = versiones,
            Mensajes = mensajes
        };
    }

    private string TipoCambio(string? original)
    {
        var tipo = (original ?? string.Empty).Trim().ToLowerInvariant();
        var mapeado = tipo switch
        {
            "datos" or "esquema" or "procedimiento" or "consulta" or "mixta" => tipo,
            "" or "actualizacion" => "datos",
            _ => "mixta"
        };
        if (mapeado != tipo)
        {
            Contar($"reorganizacion.bandeja.tipo_de_cambio.{(tipo.Length == 0 ? "vacio" : tipo)}_a_{mapeado}");
        }

        return mapeado;
    }

    private static string? NuloSiVacio(string? texto)
        => string.IsNullOrWhiteSpace(texto) ? null : texto.Trim();

    [GeneratedRegex(@"--[^\r\n]*")]
    private static partial Regex ComentarioLinea();

    [GeneratedRegex(@"/\*.*?\*/", RegexOptions.Singleline)]
    private static partial Regex ComentarioBloque();

    [GeneratedRegex(@"\s+")]
    private static partial Regex Espacios();

    [GeneratedRegex(@"n?'(?:[^']|'')*'")]
    private static partial Regex Literal();

    [GeneratedRegex(@"(?<![\w@#$])\d+(?:\.\d+)?(?![\w$])")]
    private static partial Regex Numero();

    [GeneratedRegex(@"^([A-Za-z_][\w-]*):(?:\s+(.*)|\s*)$")]
    private static partial Regex CampoYaml();

    [GeneratedRegex(@"```[\w-]*[ \t]*\n(.*?)\n[ \t]*```", RegexOptions.Singleline)]
    private static partial Regex BloqueCodigo();

    [GeneratedRegex(@"[+-]\d{2}:?\d{2}$")]
    private static partial Regex ZonaHoraria();

    [GeneratedRegex(@"(\d{8})[-_]?(\d{6})")]
    private static partial Regex MarcaTiempo();

    [GeneratedRegex(@"^\s*(?:FN|SP)\s*:\s*", RegexOptions.IgnoreCase)]
    private static partial Regex PrefijoRutina();

    [GeneratedRegex(@"^\s*JOB\s*:\s*", RegexOptions.IgnoreCase)]
    private static partial Regex PrefijoJob();

    [GeneratedRegex(@"\bCREATE\s+(?:OR\s+ALTER\s+)?(PROC(?:EDURE)?|FUNC(?:TION)?)\b", RegexOptions.IgnoreCase)]
    private static partial Regex CreacionRutina();

    [GeneratedRegex(@"\*\*Propósito:\*\*\s*(.+)")]
    private static partial Regex PropositoResultado();

    [GeneratedRegex(@"^\s*USE\s+\[?([\w$-]+)\]?\s*;", RegexOptions.IgnoreCase | RegexOptions.Multiline)]
    private static partial Regex UsoBase();

    [GeneratedRegex(@"^\s*--\s*Base\s*:\s*\[?([\w$-]+)\]?", RegexOptions.IgnoreCase | RegexOptions.Multiline)]
    private static partial Regex BaseEnComentario();

    [GeneratedRegex(@"^## \[([^\]]+)\]\s*([\w-]+)\s*\|\s*(.*)$")]
    private static partial Regex EntradaLog();

    [GeneratedRegex(@"^(Q\d+)\b")]
    private static partial Regex ConsultaEnEvento();

    [GeneratedRegex(@"\bQ(\d+)\b")]
    private static partial Regex NumeroQ();

    [GeneratedRegex(@"\w+")]
    private static partial Regex Palabra();
}
