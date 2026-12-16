using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using ErrorOr;
using Lefarma.API.Domain.Entities.Sql;
using Lefarma.API.Features.Sql.DTOs;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Shared.Errors;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace Lefarma.API.Features.Sql;

public sealed class SqlExploradorService : ISqlExploradorService
{
    private const int TiempoLimiteSegundos = 60;

    private static readonly MemoryCache CacheCatalogo = new(new MemoryCacheOptions());

    private static readonly TimeSpan VidaCacheCatalogo = TimeSpan.FromMinutes(2);

    private readonly SqlConexionesArchivo _archivo;
    private readonly ILogger<SqlExploradorService> _logger;

    public SqlExploradorService(
        SqlConexionesArchivo archivo,
        ILogger<SqlExploradorService> logger)
    {
        _archivo = archivo;
        _logger = logger;
    }

    public async Task<ErrorOr<ExploradorServidorResponse>> ObtenerServidorAsync(
        long idConexion,
        CancellationToken ct = default)
    {
        var apertura = await AbrirAsync(idConexion, "master", ct);
        if (apertura.IsError)
        {
            return apertura.Errors;
        }

        var entidad = apertura.Value.Conexion;
        var respuesta = new ExploradorServidorResponse
        {
            Servidor = entidad.Servidor,
            Puerto = entidad.Puerto
        };

        try
        {
            await using var conexionSql = new SqlConnection(apertura.Value.Cadena);
            await conexionSql.OpenAsync(ct);
            respuesta.Version = await LeerEscalarTextoAsync(
                conexionSql,
                "SELECT CAST(SERVERPROPERTY('ProductVersion') AS nvarchar(128))",
                ct);

            var filas = await LeerFilasAsync(
                conexionSql,
                "SELECT name AS nombre, state_desc AS estado, CAST(CASE WHEN database_id <= 4 OR is_distributor = 1 THEN 1 ELSE 0 END AS bit) AS es_sistema FROM sys.databases ORDER BY name",
                ct);
            foreach (var fila in filas)
            {
                respuesta.Bases.Add(new ExploradorBaseResponse
                {
                    Nombre = Texto(fila, "nombre"),
                    Estado = Texto(fila, "estado"),
                    EsSistema = Convert.ToBoolean(fila.TryGetValue("es_sistema", out var valor) ? valor ?? false : false)
                });
            }
        }
        catch (Exception ex) when (ex is SqlException or InvalidOperationException)
        {
            respuesta.Bases = [new ExploradorBaseResponse { Nombre = entidad.BaseDatos }];
            respuesta.Aviso = Recortar(ex.Message, 1000);
        }

        return respuesta;
    }

    public async Task<ErrorOr<ExploradorServidorResponse>> ObtenerServidorConCredencialesAsync(
        ExplorarServidorConexionRequest request,
        CancellationToken ct = default)
    {
        var servidor = (request.Servidor ?? string.Empty).Trim();
        var usuario = (request.Usuario ?? string.Empty).Trim();
        var contrasena = request.Contrasena ?? string.Empty;
        if (servidor.Length == 0)
        {
            return CommonErrors.Validation("servidor", "El servidor SQL es obligatorio.");
        }

        if (servidor.Length > 255)
        {
            return CommonErrors.Validation("servidor", "El servidor SQL no puede exceder 255 caracteres.");
        }

        if (request.Puerto is < 0 or > 65535)
        {
            return CommonErrors.Validation("puerto", "El puerto debe estar entre 1 y 65535.");
        }

        if (usuario.Length == 0)
        {
            return CommonErrors.Validation("usuario", "El usuario SQL es obligatorio.");
        }

        if (contrasena.Length == 0)
        {
            return CommonErrors.Validation("contrasena", "La contraseña es obligatoria.");
        }

        var puerto = request.Puerto <= 0 ? 1433 : request.Puerto;
        var cadena = ConstruirCadena(servidor, puerto, "master", usuario, contrasena);
        var respuesta = new ExploradorServidorResponse
        {
            Servidor = servidor,
            Puerto = puerto
        };

        try
        {
            await using var conexionSql = new SqlConnection(cadena);
            await conexionSql.OpenAsync(ct);
            respuesta.Version = await LeerEscalarTextoAsync(
                conexionSql,
                "SELECT CAST(SERVERPROPERTY('ProductVersion') AS nvarchar(128))",
                ct);

            var filas = await LeerFilasAsync(
                conexionSql,
                "SELECT name AS nombre, state_desc AS estado, CAST(CASE WHEN database_id <= 4 OR is_distributor = 1 THEN 1 ELSE 0 END AS bit) AS es_sistema FROM sys.databases ORDER BY name",
                ct);
            foreach (var fila in filas)
            {
                respuesta.Bases.Add(new ExploradorBaseResponse
                {
                    Nombre = Texto(fila, "nombre"),
                    Estado = Texto(fila, "estado"),
                    EsSistema = Convert.ToBoolean(fila.TryGetValue("es_sistema", out var valor) ? valor ?? false : false)
                });
            }
        }
        catch (Exception ex) when (ex is SqlException or InvalidOperationException)
        {
            return Error.Failure("Sql.BasesFallidas", Recortar(ex.Message, 1000));
        }

        return respuesta;
    }

    public async Task<ErrorOr<ExploradorListaResponse>> ListarAsync(
        long idConexion,
        string ambito,
        string? baseDatos,
        string categoria,
        CancellationToken ct = default)
    {
        var ambitoNormal = NormalizarAmbito(ambito);
        var categoriaNormal = (categoria ?? string.Empty).Trim().ToLowerInvariant();
        var consulta = ConsultaLista(ambitoNormal, categoriaNormal);
        if (consulta is null)
        {
            return CommonErrors.Validation("categoria", $"La categoría '{categoria}' no existe en el explorador.");
        }

        var apertura = await AbrirParaCategoriaAsync(idConexion, ambitoNormal, baseDatos, categoriaNormal, ct);
        if (apertura.IsError)
        {
            return apertura.Errors;
        }

        var respuesta = new ExploradorListaResponse
        {
            Categoria = categoriaNormal,
            Ambito = ambitoNormal,
            BaseDatos = apertura.Value.BaseDestino
        };

        try
        {
            await using var conexionSql = new SqlConnection(apertura.Value.Cadena);
            await conexionSql.OpenAsync(ct);
            respuesta.Items = await LeerItemsAsync(conexionSql, consulta.Value.Sql, ct);
        }
        catch (Exception ex) when (ex is SqlException or InvalidOperationException)
        {
            respuesta.Aviso = Recortar(ex.Message, 1000);
        }

        return respuesta;
    }

    public async Task<ErrorOr<ExploradorDetalleResponse>> ObtenerDetalleAsync(
        long idConexion,
        string ambito,
        string? baseDatos,
        string categoria,
        string? esquema,
        string? nombre,
        long? objectId,
        CancellationToken ct = default)
    {
        var ambitoNormal = NormalizarAmbito(ambito);
        var categoriaNormal = (categoria ?? string.Empty).Trim().ToLowerInvariant();
        if (ConsultaLista(ambitoNormal, categoriaNormal) is null)
        {
            return CommonErrors.Validation("categoria", $"La categoría '{categoria}' no existe en el explorador.");
        }

        var apertura = await AbrirParaCategoriaAsync(idConexion, ambitoNormal, baseDatos, categoriaNormal, ct);
        if (apertura.IsError)
        {
            return apertura.Errors;
        }

        var respuesta = new ExploradorDetalleResponse { Titulo = nombre ?? categoriaNormal };

        try
        {
            await using var conexionSql = new SqlConnection(apertura.Value.Cadena);
            await conexionSql.OpenAsync(ct);

            switch (categoriaNormal)
            {
                case "tablas":
                case "tablas-sistema":
                case "vistas":
                case "procedimientos":
                case "funciones":
                case "disparadores":
                case "sinonimos":
                case "tipos":
                case "secuencias":
                    await DetalleObjetoAsync(conexionSql, categoriaNormal, esquema, nombre, objectId, respuesta, ct);
                    break;
                case "esquemas":
                    await DetalleEsquemaAsync(conexionSql, nombre, respuesta, ct);
                    break;
                case "usuarios":
                case "roles-db":
                    await DetallePrincipalBaseAsync(conexionSql, categoriaNormal, nombre, respuesta, ct);
                    break;
                case "certificados":
                    await DetalleCertificadoAsync(conexionSql, nombre, respuesta, ct);
                    break;
                case "almacenamiento":
                    await DetalleArchivoAsync(conexionSql, nombre, respuesta, ct);
                    break;
                case "diagramas":
                    await DetalleDiagramaAsync(conexionSql, nombre, respuesta, ct);
                    break;
                case "query-store":
                    await DetalleQueryStoreAsync(conexionSql, respuesta, ct);
                    break;
                case "logins":
                    await DetalleLoginAsync(conexionSql, nombre, respuesta, ct);
                    break;
                case "roles-servidor":
                    await DetalleRolServidorAsync(conexionSql, nombre, respuesta, ct);
                    break;
                case "servidores-vinculados":
                    await DetalleServidorVinculadoAsync(conexionSql, nombre, respuesta, ct);
                    break;
                case "endpoints":
                    await DetalleEndpointAsync(conexionSql, nombre, respuesta, ct);
                    break;
                case "disparadores-servidor":
                    await DetalleDisparadorServidorAsync(conexionSql, nombre, objectId, respuesta, ct);
                    break;
                case "auditorias":
                    await DetalleAuditoriaAsync(conexionSql, nombre, respuesta, ct);
                    break;
                case "sesiones-xevent":
                    await DetalleSesionXEventAsync(conexionSql, nombre, respuesta, ct);
                    break;
                case "opciones-configuracion":
                    await DetalleOpcionAsync(conexionSql, nombre, respuesta, ct);
                    break;
                case "grupos-disponibilidad":
                    await DetalleGrupoDisponibilidadAsync(conexionSql, nombre, respuesta, ct);
                    break;
                case "sesiones-activas":
                    await DetalleSesionActivaAsync(conexionSql, objectId, nombre, respuesta, ct);
                    break;
                case "trabajos-agente":
                    await DetalleTrabajoAgenteAsync(conexionSql, nombre, respuesta, ct);
                    break;
                default:
                    respuesta.Lineas.Add(new ExploradorLineaResponse { Etiqueta = "Nombre", Valor = nombre ?? string.Empty });
                    respuesta.Aviso = "Este objeto no tiene detalle adicional con la credencial de lectura.";
                    break;
            }
        }
        catch (Exception ex) when (ex is SqlException or InvalidOperationException)
        {
            respuesta.Aviso = Recortar(ex.Message, 1000);
        }

        return respuesta;
    }

    public async Task<ErrorOr<SqlCatalogoResponse>> ObtenerCatalogoAsync(
        long idConexion,
        string baseDatos,
        bool refrescar = false,
        CancellationToken ct = default)
    {
        var baseDestino = (baseDatos ?? string.Empty).Trim();
        if (!EsNombreBaseValido(baseDestino))
        {
            return CommonErrors.Validation("baseDatos", "El nombre de la base de datos no es válido.");
        }

        var claveCache = $"sql-catalogo-{idConexion}-{baseDestino}";
        if (!refrescar && CacheCatalogo.TryGetValue(claveCache, out SqlCatalogoResponse? enCache) && enCache is not null)
        {
            return enCache;
        }

        var apertura = await AbrirAsync(idConexion, baseDestino, ct);
        if (apertura.IsError)
        {
            return apertura.Errors;
        }

        var respuesta = new SqlCatalogoResponse { BaseDatos = baseDestino };
        var avisos = new List<string>();

        var cadena = apertura.Value.Cadena;

        async Task<(List<Dictionary<string, object?>> Filas, string? Aviso)> ParteAsync(string sql)
        {
            try
            {
                await using var conexionParte = new SqlConnection(cadena);
                await conexionParte.OpenAsync(ct);
                return (await LeerFilasAsync(conexionParte, sql, ct), null);
            }
            catch (Exception ex) when (ex is SqlException or InvalidOperationException)
            {
                return ([], Recortar(ex.Message, 500));
            }
        }

        var tareaEsquemas = ParteAsync("SELECT name AS nombre FROM sys.schemas ORDER BY name");
        var tareaObjetos = ParteAsync(
            """
            SELECT s.name AS esquema, o.name AS nombre,
                CASE o.type
                    WHEN 'U' THEN N'tabla' WHEN 'V' THEN N'vista'
                    WHEN 'P' THEN N'procedimiento' WHEN 'X' THEN N'procedimiento'
                    WHEN 'FN' THEN N'función' WHEN 'FS' THEN N'función' WHEN 'FT' THEN N'función'
                    WHEN 'IF' THEN N'función' WHEN 'TF' THEN N'función'
                    WHEN 'TR' THEN N'disparador' WHEN 'SN' THEN N'sinónimo'
                    WHEN 'SQ' THEN N'secuencia' WHEN 'TT' THEN N'tipo-tabla' ELSE o.type_desc
                END AS tipo,
                CAST(o.object_id AS bigint) AS oid
            FROM sys.objects o
            JOIN sys.schemas s ON s.schema_id = o.schema_id
            WHERE o.is_ms_shipped = 0
              AND o.type IN ('U','V','P','X','FN','FS','FT','IF','TF','TR','SN','SQ','TT')
            ORDER BY s.name, o.name
            """);
        var tareaColumnas = ParteAsync(
            """
            SELECT CAST(c.object_id AS bigint) AS oid, c.name AS nombre, t.name AS tipo, c.is_nullable
            FROM sys.columns c
            JOIN sys.types t ON t.user_type_id = c.user_type_id
            JOIN sys.objects o ON o.object_id = c.object_id
            WHERE o.type IN ('U','V','IF','TF') AND o.is_ms_shipped = 0
            ORDER BY c.object_id, c.column_id
            """);
        var tareaParametros = ParteAsync(
            """
            SELECT CAST(p.object_id AS bigint) AS oid, p.name AS nombre, t.name AS tipo, p.is_output
            FROM sys.parameters p
            JOIN sys.types t ON t.user_type_id = p.user_type_id
            JOIN sys.objects o ON o.object_id = p.object_id
            WHERE o.type IN ('P','X','FN','FS','FT','IF','TF') AND p.parameter_id > 0
            ORDER BY p.object_id, p.parameter_id
            """);

        await Task.WhenAll(tareaEsquemas, tareaObjetos, tareaColumnas, tareaParametros);

        foreach (var aviso in new[] { tareaEsquemas.Result.Aviso, tareaObjetos.Result.Aviso, tareaColumnas.Result.Aviso, tareaParametros.Result.Aviso })
        {
            if (aviso is not null)
            {
                avisos.Add(aviso);
            }
        }

        respuesta.Esquemas = tareaEsquemas.Result.Filas.Select(fila => Texto(fila, "nombre")).Where(n => n.Length > 0).ToList();
        var filasObjetos = tareaObjetos.Result.Filas;

        var columnasPorOid = new Dictionary<long, List<SqlCatalogoColumnaResponse>>();
        foreach (var fila in tareaColumnas.Result.Filas)
        {
            var oid = Numero(fila, "oid");
            if (oid is null)
            {
                continue;
            }

            if (!columnasPorOid.TryGetValue(oid.Value, out var lista))
            {
                lista = [];
                columnasPorOid[oid.Value] = lista;
            }

            lista.Add(new SqlCatalogoColumnaResponse
            {
                Nombre = Texto(fila, "nombre"),
                Tipo = Texto(fila, "tipo"),
                EsNulable = Convert.ToBoolean(fila.TryGetValue("is_nullable", out var valor) ? valor ?? false : false)
            });
        }

        var parametrosPorOid = new Dictionary<long, List<string>>();
        foreach (var fila in tareaParametros.Result.Filas)
        {
            var oid = Numero(fila, "oid");
            if (oid is null)
            {
                continue;
            }

            if (!parametrosPorOid.TryGetValue(oid.Value, out var lista))
            {
                lista = [];
                parametrosPorOid[oid.Value] = lista;
            }

            var salida = Convert.ToBoolean(fila.TryGetValue("is_output", out var valor) ? valor ?? false : false);
            lista.Add($"{Texto(fila, "nombre")} {Texto(fila, "tipo")}{(salida ? " OUTPUT" : string.Empty)}".Trim());
        }

        foreach (var fila in filasObjetos)
        {
            var oid = Numero(fila, "oid");
            var objeto = new SqlCatalogoObjetoResponse
            {
                Esquema = Texto(fila, "esquema"),
                Nombre = Texto(fila, "nombre"),
                Tipo = Texto(fila, "tipo")
            };
            if (oid is not null)
            {
                if (columnasPorOid.TryGetValue(oid.Value, out var columnas))
                {
                    objeto.Columnas = columnas;
                }

                if (parametrosPorOid.TryGetValue(oid.Value, out var parametros))
                {
                    objeto.Parametros = parametros;
                }
            }

            respuesta.Objetos.Add(objeto);
        }

        if (avisos.Count > 0)
        {
            respuesta.Aviso = string.Join(" ", avisos.Distinct());
        }

        if (respuesta.Objetos.Count > 0)
        {
            CacheCatalogo.Set(claveCache, respuesta, VidaCacheCatalogo);
        }

        return respuesta;
    }

    private async Task DetalleObjetoAsync(
        SqlConnection conexionSql,
        string categoria,
        string? esquema,
        string? nombre,
        long? objectId,
        ExploradorDetalleResponse respuesta,
        CancellationToken ct)
    {
        var oid = objectId;
        if (oid is null && !string.IsNullOrWhiteSpace(nombre))
        {
            if (categoria == "tipos")
            {
                var filas = await LeerFilasAsync(
                    conexionSql,
                    "SELECT CAST(user_type_id AS bigint) AS oid FROM sys.types WHERE name = @nombre",
                    ct,
                    ("@nombre", nombre));
                oid = filas.Count > 0 ? Numero(filas[0], "oid") : null;
            }
            else
            {
                oid = await ResolverOidAsync(conexionSql, esquema ?? string.Empty, nombre, ct);
            }
        }

        if (oid is null)
        {
            respuesta.Aviso = "No se encontró el object_id del objeto.";
            return;
        }

        if (categoria == "tipos")
        {
            respuesta.Lineas.Add(new ExploradorLineaResponse { Etiqueta = "Tipo definido por el usuario", Valor = nombre ?? string.Empty });
            var filasTipo = await LeerFilasAsync(
                conexionSql,
                """
                SELECT t.name AS nombre, st.name AS tipo_sistema, t.max_length, t.precision, t.scale, t.is_nullable, t.is_user_defined, t.is_assembly_type
                FROM sys.types t
                JOIN sys.types st ON st.user_type_id = t.system_type_id
                WHERE t.user_type_id = @oid
                """,
                ct,
                ("@oid", oid.Value));
            AgregarLineas(filasTipo, respuesta, ("Tipo del sistema", "tipo_sistema"), ("Longitud máxima", "max_length"), ("Precisión", "precision"), ("Escala", "scale"), ("Permite nulos", "is_nullable"), ("Tipo de ensamblado", "is_assembly_type"));
            return;
        }

        if (categoria == "secuencias")
        {
            var filasSecuencia = await LeerFilasAsync(
                conexionSql,
                """
                SELECT sq2.name AS esquema, sq.name AS nombre, sq.start_value, sq.increment, sq.minimum_value, sq.maximum_value, sq.is_cyclic, sq.cache_size, sq.current_value
                FROM sys.sequences sq
                JOIN sys.objects s ON s.object_id = sq.object_id
                JOIN sys.schemas sq2 ON sq2.schema_id = s.schema_id
                WHERE sq.object_id = @oid
                """,
                ct,
                ("@oid", oid.Value));
            AgregarLineas(filasSecuencia, respuesta, ("Valor inicial", "start_value"), ("Incremento", "increment"), ("Mínimo", "minimum_value"), ("Máximo", "maximum_value"), ("Valor actual", "current_value"), ("Cíclica", "is_cyclic"), ("Tamaño de caché", "cache_size"));
            return;
        }

        var filasMeta = await LeerFilasAsync(
            conexionSql,
            """
            SELECT s.name AS esquema, o.name AS nombre, o.type_desc AS tipo,
                CONVERT(nvarchar(30), o.create_date, 120) AS creado,
                CONVERT(nvarchar(30), o.modify_date, 120) AS modificado
            FROM sys.objects o
            JOIN sys.schemas s ON s.schema_id = o.schema_id
            WHERE o.object_id = @oid
            """,
            ct,
            ("@oid", oid.Value));
        AgregarLineas(filasMeta, respuesta, ("Esquema", "esquema"), ("Nombre", "nombre"), ("Tipo", "tipo"), ("Creado", "creado"), ("Modificado", "modificado"));

        if (categoria == "sinonimos")
        {
            var filasSinonimo = await LeerFilasAsync(
                conexionSql,
                "SELECT base_object_name AS destino FROM sys.synonyms WHERE object_id = @oid",
                ct,
                ("@oid", oid.Value));
            AgregarLineas(filasSinonimo, respuesta, ("Apunta a", "destino"));
            return;
        }

        if (categoria == "tablas" || categoria == "tablas-sistema")
        {
            await DetalleTablaAsync(conexionSql, oid.Value, esquema ?? Texto(filasMeta.FirstOrDefault() ?? [], "esquema"), nombre ?? Texto(filasMeta.FirstOrDefault() ?? [], "nombre"), respuesta, ct);
            return;
        }

        var filasParametros = await LeerFilasAsync(
            conexionSql,
            """
            SELECT p.parameter_id, p.name AS nombre, t.name AS tipo, p.has_default_value, p.default_value, p.is_output
            FROM sys.parameters p
            JOIN sys.types t ON t.user_type_id = p.user_type_id
            WHERE p.object_id = @oid AND p.parameter_id > 0
            ORDER BY p.parameter_id
            """,
            ct,
            ("@oid", oid.Value));
        foreach (var fila in filasParametros)
        {
            var nombreParam = Texto(fila, "nombre");
            var valor = Texto(fila, "tipo");
            if (Convert.ToBoolean(fila.TryGetValue("has_default_value", out var conDefault) ? conDefault ?? false : false))
            {
                valor += " = " + Texto(fila, "default_value");
            }

            if (Convert.ToBoolean(fila.TryGetValue("is_output", out var salida) ? salida ?? false : false))
            {
                valor += " OUTPUT";
            }

            respuesta.Lineas.Add(new ExploradorLineaResponse { Etiqueta = $"Parámetro {nombreParam}", Valor = valor.Trim() });
        }

        if (categoria == "funciones")
        {
            var tipoRetorno = await LeerEscalarTextoAsync(
                conexionSql,
                "SELECT t.name FROM sys.objects o JOIN sys.types t ON t.user_type_id = o.return_type_id WHERE o.object_id = @oid",
                ct,
                ("@oid", oid.Value));
            if (!string.IsNullOrWhiteSpace(tipoRetorno))
            {
                respuesta.Lineas.Add(new ExploradorLineaResponse { Etiqueta = "Tipo de retorno", Valor = tipoRetorno });
            }
        }

        if (categoria == "disparadores")
        {
            var padre = await LeerEscalarTextoAsync(
                conexionSql,
                "SELECT s.name + '.' + o.name FROM sys.triggers t JOIN sys.objects o ON o.object_id = t.parent_id JOIN sys.schemas s ON s.schema_id = o.schema_id WHERE t.object_id = @oid",
                ct,
                ("@oid", oid.Value));
            if (!string.IsNullOrWhiteSpace(padre))
            {
                respuesta.Lineas.Add(new ExploradorLineaResponse { Etiqueta = "Sobre", Valor = padre });
            }
        }

        respuesta.Definicion = await LeerEscalarTextoAsync(
            conexionSql,
            "SELECT CAST(OBJECT_DEFINITION(@oid) AS nvarchar(max))",
            ct,
            ("@oid", oid.Value));
    }

    private async Task DetalleTablaAsync(
        SqlConnection conexionSql,
        long oid,
        string esquema,
        string nombre,
        ExploradorDetalleResponse respuesta,
        CancellationToken ct)
    {
        var filasColumnas = await LeerFilasAsync(
            conexionSql,
            """
            SELECT c.column_id, c.name AS nombre,
                CASE
                    WHEN t.name IN (N'char', N'varchar', N'binary', N'varbinary') THEN t.name + N'(' + CAST(c.max_length AS nvarchar(20)) + N')'
                    WHEN t.name IN (N'nchar', N'nvarchar') THEN CASE WHEN c.max_length = -1 THEN t.name + N'(max)' ELSE t.name + N'(' + CAST(c.max_length / 2 AS nvarchar(20)) + N')' END
                    WHEN t.name IN (N'decimal', N'numeric') THEN t.name + N'(' + CAST(c.precision AS nvarchar(20)) + N',' + CAST(c.scale AS nvarchar(20)) + N')'
                    WHEN t.name IN (N'datetime2', N'datetimeoffset', N'time') THEN t.name + '(' + CAST(c.scale AS nvarchar(20)) + ')'
                    ELSE t.name
                END AS tipo,
                c.is_nullable, c.is_identity, c.seed_value, c.increment_value, c.is_computed,
                cc.definition AS definicion_computada, dc.definition AS definicion_default
            FROM sys.columns c
            JOIN sys.types t ON t.user_type_id = c.user_type_id
            LEFT JOIN sys.computed_columns cc ON cc.object_id = c.object_id AND cc.column_id = c.column_id
            LEFT JOIN sys.default_constraints dc ON dc.object_id = c.default_object_id
            WHERE c.object_id = @oid
            ORDER BY c.column_id
            """,
            ct,
            ("@oid", oid));

        foreach (var fila in filasColumnas)
        {
            var valor = new StringBuilder();
            valor.Append(Texto(fila, "tipo"));
            valor.Append(Convert.ToBoolean(fila.TryGetValue("is_nullable", out var nulable) ? nulable ?? false : false) ? " NULL" : " NOT NULL");
            if (Convert.ToBoolean(fila.TryGetValue("is_identity", out var identidad) ? identidad ?? false : false))
            {
                valor.Append($" IDENTITY({Texto(fila, "seed_value")},{Texto(fila, "increment_value")})");
            }

            var computada = Texto(fila, "definicion_computada");
            if (computada.Length > 0)
            {
                valor.Append(" = " + computada);
            }

            var porDefecto = Texto(fila, "definicion_default");
            if (porDefecto.Length > 0)
            {
                valor.Append(" DEFAULT " + porDefecto);
            }

            respuesta.Lineas.Add(new ExploradorLineaResponse
            {
                Etiqueta = Texto(fila, "nombre"),
                Valor = valor.ToString().Trim()
            });
        }

        var filasIndices = await LeerFilasAsync(
            conexionSql,
            """
            SELECT i.name AS nombre, i.type_desc AS tipo, i.is_unique, i.is_primary_key, i.is_unique_constraint,
                STUFF((SELECT N', ' + c.name FROM sys.index_columns ic JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id WHERE ic.object_id = i.object_id AND ic.index_id = i.index_id ORDER BY ic.key_ordinal FOR XML PATH(''), TYPE).value('.', 'nvarchar(max)'), 1, 2, N'') AS columnas,
                i.filter_definition AS filtro
            FROM sys.indexes i
            WHERE i.object_id = @oid AND i.index_id > 0
            ORDER BY i.index_id
            """,
            ct,
            ("@oid", oid));
        foreach (var fila in filasIndices)
        {
            var valor = new StringBuilder();
            valor.Append(Texto(fila, "tipo"));
            if (Convert.ToBoolean(fila.TryGetValue("is_unique", out var unico) ? unico ?? false : false))
            {
                valor.Append(" único");
            }

            if (Convert.ToBoolean(fila.TryGetValue("is_primary_key", out var pk) ? pk ?? false : false))
            {
                valor.Append(" · llave primaria");
            }

            valor.Append(" · " + Texto(fila, "columnas"));
            var filtro = Texto(fila, "filtro");
            if (filtro.Length > 0)
            {
                valor.Append(" · WHERE " + filtro);
            }

            respuesta.Lineas.Add(new ExploradorLineaResponse
            {
                Etiqueta = "Índice: " + (Texto(fila, "nombre").Length > 0 ? Texto(fila, "nombre") : "(sin nombre)"),
                Valor = valor.ToString().Trim()
            });
        }

        var filasFk = await LeerFilasAsync(
            conexionSql,
            """
            SELECT fk.name AS nombre,
                STUFF((SELECT N', ' + sc.name + N' -> ' + rc.name FROM sys.foreign_key_columns fkc JOIN sys.columns sc ON sc.object_id = fkc.parent_object_id AND sc.column_id = fkc.parent_column_id JOIN sys.columns rc ON rc.object_id = fkc.referenced_object_id AND rc.column_id = fkc.referenced_column_id WHERE fkc.constraint_object_id = fk.object_id ORDER BY fkc.constraint_column_id FOR XML PATH(''), TYPE).value('.', 'nvarchar(max)'), 1, 2, N'') AS columnas
            FROM sys.foreign_keys fk
            WHERE fk.parent_object_id = @oid
            """,
            ct,
            ("@oid", oid));
        foreach (var fila in filasFk)
        {
            respuesta.Lineas.Add(new ExploradorLineaResponse
            {
                Etiqueta = "Llave foránea: " + Texto(fila, "nombre"),
                Valor = Texto(fila, "columnas")
            });
        }

        var filasChecks = await LeerFilasAsync(
            conexionSql,
            "SELECT name AS nombre, definition AS definicion FROM sys.check_constraints WHERE parent_object_id = @oid",
            ct,
            ("@oid", oid));
        foreach (var fila in filasChecks)
        {
            respuesta.Lineas.Add(new ExploradorLineaResponse
            {
                Etiqueta = "CHECK: " + Texto(fila, "nombre"),
                Valor = Texto(fila, "definicion")
            });
        }

        var filasDisparadores = await LeerFilasAsync(
            conexionSql,
            "SELECT name AS nombre FROM sys.triggers WHERE parent_id = @oid AND is_ms_shipped = 0 ORDER BY name",
            ct,
            ("@oid", oid));
        foreach (var fila in filasDisparadores)
        {
            respuesta.Lineas.Add(new ExploradorLineaResponse { Etiqueta = "Disparador", Valor = Texto(fila, "nombre") });
        }

        var filasTamano = await LeerFilasAsync(
            conexionSql,
            """
            SELECT ACK.row_count AS filas,
                CAST(ISNULL(SUM(ACK.total_pages), 0) * 8 / 1024 AS nvarchar(30)) AS mb
            FROM (SELECT DISTINCT p.index_id FROM sys.partitions p WHERE p.object_id = @oid) AS idx
            JOIN sys.dm_db_partition_stats ACK ON ACK.object_id = @oid AND ACK.index_id = idx.index_id
            GROUP BY ACK.row_count
            """,
            ct,
            ("@oid", oid));
        foreach (var fila in filasTamano)
        {
            respuesta.Lineas.Add(new ExploradorLineaResponse { Etiqueta = "Filas (aprox.)", Valor = Texto(fila, "filas") });
            respuesta.Lineas.Add(new ExploradorLineaResponse { Etiqueta = "Tamaño reservado (MB aprox.)", Valor = Texto(fila, "mb") });
        }

        respuesta.Script = await GenerarScriptTablaAsync(conexionSql, oid, esquema, nombre, filasColumnas, ct);
    }

    private async Task<string> GenerarScriptTablaAsync(
        SqlConnection conexionSql,
        long oid,
        string esquema,
        string nombre,
        List<Dictionary<string, object?>> filasColumnas,
        CancellationToken ct)
    {
        var filasPk = await LeerFilasAsync(
            conexionSql,
            """
            SELECT kc.name AS nombre,
                STUFF((SELECT N', [' + c.name + N']' FROM sys.index_columns ic JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id WHERE ic.object_id = kc.parent_object_id AND ic.index_id = kc.unique_index_id AND ic.is_included_column = 0 ORDER BY ic.key_ordinal FOR XML PATH(''), TYPE).value('.', 'nvarchar(max)'), 1, 2, N'') AS columnas
            FROM sys.key_constraints kc
            WHERE kc.parent_object_id = @oid AND kc.type = 'PK'
            """,
            ct,
            ("@oid", oid));

        var script = new StringBuilder();
        script.AppendLine($"CREATE TABLE [{EntreCorchetes(esquema)}].[{EntreCorchetes(nombre)}] (");
        var lineasColumnas = new List<string>();
        foreach (var fila in filasColumnas)
        {
            var linea = new StringBuilder();
            linea.Append($"    [{EntreCorchetes(Texto(fila, "nombre"))}] {Texto(fila, "tipo")}");
            if (Convert.ToBoolean(fila.TryGetValue("is_identity", out var identidad) ? identidad ?? false : false))
            {
                linea.Append($" IDENTITY({Texto(fila, "seed_value")},{Texto(fila, "increment_value")})");
            }

            linea.Append(Convert.ToBoolean(fila.TryGetValue("is_nullable", out var nulable) ? nulable ?? false : false) ? " NULL" : " NOT NULL");
            var computada = Texto(fila, "definicion_computada");
            if (computada.Length > 0)
            {
                linea.Append(" AS " + computada);
            }
            else
            {
                var porDefecto = Texto(fila, "definicion_default");
                if (porDefecto.Length > 0)
                {
                    linea.Append(" DEFAULT " + porDefecto);
                }
            }

            lineasColumnas.Add(linea.ToString());
        }

        foreach (var fila in filasPk)
        {
            lineasColumnas.Add($"    CONSTRAINT [{EntreCorchetes(Texto(fila, "nombre"))}] PRIMARY KEY CLUSTERED ({Texto(fila, "columnas")})");
        }

        script.AppendLine(string.Join("," + Environment.NewLine, lineasColumnas));
        script.AppendLine(");");

        var filasFk = await LeerFilasAsync(
            conexionSql,
            """
            SELECT fk.name AS nombre, rs.name AS ref_esquema, ro.name AS ref_tabla,
                fk.delete_referential_action_desc AS al_borrar, fk.update_referential_action_desc AS al_actualizar,
                STUFF((SELECT N', [' + sc.name + N']' FROM sys.foreign_key_columns fkc JOIN sys.columns sc ON sc.object_id = fkc.parent_object_id AND sc.column_id = fkc.parent_column_id WHERE fkc.constraint_object_id = fk.object_id ORDER BY fkc.constraint_column_id FOR XML PATH(''), TYPE).value('.', 'nvarchar(max)'), 1, 2, N'') AS columnas,
                STUFF((SELECT N', [' + rc.name + N']' FROM sys.foreign_key_columns fkc JOIN sys.columns rc ON rc.object_id = fkc.referenced_object_id AND rc.column_id = fkc.referenced_column_id WHERE fkc.constraint_object_id = fk.object_id ORDER BY fkc.constraint_column_id FOR XML PATH(''), TYPE).value('.', 'nvarchar(max)'), 1, 2, N'') AS ref_columnas
            FROM sys.foreign_keys fk
            JOIN sys.objects ro ON ro.object_id = fk.referenced_object_id
            JOIN sys.schemas rs ON rs.schema_id = ro.schema_id
            WHERE fk.parent_object_id = @oid
            """,
            ct,
            ("@oid", oid));
        foreach (var fila in filasFk)
        {
            script.AppendLine();
            script.AppendLine($"ALTER TABLE [{EntreCorchetes(esquema)}].[{EntreCorchetes(nombre)}] WITH CHECK ADD CONSTRAINT [{EntreCorchetes(Texto(fila, "nombre"))}] FOREIGN KEY ({Texto(fila, "columnas")}) REFERENCES [{EntreCorchetes(Texto(fila, "ref_esquema"))}].[{EntreCorchetes(Texto(fila, "ref_tabla"))}] ({Texto(fila, "ref_columnas")});");
            script.AppendLine($"ALTER TABLE [{EntreCorchetes(esquema)}].[{EntreCorchetes(nombre)}] CHECK CONSTRAINT [{EntreCorchetes(Texto(fila, "nombre"))}];");
        }

        var filasIndices = await LeerFilasAsync(
            conexionSql,
            """
            SELECT i.name AS nombre, i.type_desc AS tipo, i.is_unique,
                STUFF((SELECT N', [' + c.name + N']' FROM sys.index_columns ic JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id WHERE ic.object_id = i.object_id AND ic.index_id = i.index_id AND ic.is_included_column = 0 ORDER BY ic.key_ordinal FOR XML PATH(''), TYPE).value('.', 'nvarchar(max)'), 1, 2, N'') AS columnas,
                STUFF((SELECT N', [' + c.name + N']' FROM sys.index_columns ic JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id WHERE ic.object_id = i.object_id AND ic.index_id = i.index_id AND ic.is_included_column = 1 ORDER BY ic.index_column_id FOR XML PATH(''), TYPE).value('.', 'nvarchar(max)'), 1, 2, N'') AS incluidas,
                i.filter_definition AS filtro
            FROM sys.indexes i
            WHERE i.object_id = @oid AND i.index_id > 1 AND i.is_primary_key = 0 AND i.is_unique_constraint = 0
            ORDER BY i.index_id
            """,
            ct,
            ("@oid", oid));
        foreach (var fila in filasIndices)
        {
            var unico = Convert.ToBoolean(fila.TryGetValue("is_unique", out var valor) ? valor ?? false : false);
            var tipoIndice = Texto(fila, "tipo").Equals("CLUSTERED", StringComparison.OrdinalIgnoreCase) ? "CLUSTERED" : "NONCLUSTERED";
            var linea = $"CREATE {(unico ? "UNIQUE " : string.Empty)}{tipoIndice} INDEX [{EntreCorchetes(Texto(fila, "nombre"))}] ON [{EntreCorchetes(esquema)}].[{EntreCorchetes(nombre)}] ({Texto(fila, "columnas")})";
            var incluidas = Texto(fila, "incluidas");
            if (incluidas.Length > 0)
            {
                linea += $" INCLUDE ({incluidas})";
            }

            var filtro = Texto(fila, "filtro");
            if (filtro.Length > 0)
            {
                linea += " WHERE " + filtro;
            }

            script.AppendLine(linea + ";");
        }

        return script.ToString().Trim();
    }

    private async Task DetalleEsquemaAsync(
        SqlConnection conexionSql,
        string? nombre,
        ExploradorDetalleResponse respuesta,
        CancellationToken ct)
    {
        var filas = await LeerFilasAsync(
            conexionSql,
            """
            SELECT sc.name AS nombre, dp.name AS propietario,
                (SELECT COUNT(*) FROM sys.objects o WHERE o.schema_id = sc.schema_id) AS objetos,
                (SELECT COUNT(*) FROM sys.database_principals u WHERE u.default_schema_name = sc.name) AS usuarios
            FROM sys.schemas sc
            LEFT JOIN sys.database_principals dp ON dp.principal_id = sc.principal_id
            WHERE sc.name = @nombre
            """,
            ct,
            ("@nombre", nombre ?? string.Empty));
        AgregarLineas(filas, respuesta, ("Esquema", "nombre"), ("Propietario", "propietario"), ("Objetos", "objetos"), ("Usuarios con este esquema por defecto", "usuarios"));
    }

    private async Task DetallePrincipalBaseAsync(
        SqlConnection conexionSql,
        string categoria,
        string? nombre,
        ExploradorDetalleResponse respuesta,
        CancellationToken ct)
    {
        var filas = await LeerFilasAsync(
            conexionSql,
            """
            SELECT dp.name AS nombre, dp.type_desc AS tipo, dp.default_schema_name AS esquema_predeterminado,
                CONVERT(nvarchar(30), dp.create_date, 120) AS creado
            FROM sys.database_principals dp
            WHERE dp.name = @nombre
            """,
            ct,
            ("@nombre", nombre ?? string.Empty));
        AgregarLineas(filas, respuesta, ("Nombre", "nombre"), ("Tipo", "tipo"), ("Esquema por defecto", "esquema_predeterminado"), ("Creado", "creado"));

        var sqlMiembros = categoria == "roles-db"
            ? """
              SELECT m2.name AS miembro
              FROM sys.database_role_members drm
              JOIN sys.database_principals r ON r.principal_id = drm.role_principal_id
              JOIN sys.database_principals m2 ON m2.principal_id = drm.member_principal_id
              WHERE r.name = @nombre
              ORDER BY m2.name
              """
            : """
              SELECT r.name AS miembro
              FROM sys.database_role_members drm
              JOIN sys.database_principals u ON u.principal_id = drm.member_principal_id
              JOIN sys.database_principals r ON r.principal_id = drm.role_principal_id
              WHERE u.name = @nombre
              ORDER BY r.name
              """;
        var filasMiembros = await LeerFilasAsync(conexionSql, sqlMiembros, ct, ("@nombre", nombre ?? string.Empty));
        var etiqueta = categoria == "roles-db" ? "Miembro" : "Rol";
        foreach (var fila in filasMiembros)
        {
            respuesta.Lineas.Add(new ExploradorLineaResponse { Etiqueta = etiqueta, Valor = Texto(fila, "miembro") });
        }
    }

    private async Task DetalleCertificadoAsync(
        SqlConnection conexionSql,
        string? nombre,
        ExploradorDetalleResponse respuesta,
        CancellationToken ct)
    {
        var filas = await LeerFilasAsync(
            conexionSql,
            """
            SELECT name AS nombre, subject, issuer, CONVERT(nvarchar(30), expiry_date, 120) AS vence
            FROM sys.certificates
            WHERE name = @nombre
            """,
            ct,
            ("@nombre", nombre ?? string.Empty));
        AgregarLineas(filas, respuesta, ("Certificado", "nombre"), ("Asunto", "subject"), ("Emisor", "issuer"), ("Vence", "vence"));
    }

    private async Task DetalleArchivoAsync(
        SqlConnection conexionSql,
        string? nombre,
        ExploradorDetalleResponse respuesta,
        CancellationToken ct)
    {
        var filas = await LeerFilasAsync(
            conexionSql,
            """
            SELECT name AS nombre, physical_name AS ruta, type_desc AS tipo, state_desc AS estado,
                CAST(size * 8 / 1024 AS nvarchar(30)) AS mb,
                CAST(growth AS nvarchar(30)) AS crecimiento, is_percent_growth, CAST(max_size AS nvarchar(30)) AS tamano_max_bytes
            FROM sys.database_files
            WHERE name = @nombre
            """,
            ct,
            ("@nombre", nombre ?? string.Empty));
        AgregarLineas(filas, respuesta, ("Archivo", "nombre"), ("Ruta física", "ruta"), ("Tipo", "tipo"), ("Estado", "estado"), ("Tamaño (MB)", "mb"), ("Crecimiento", "crecimiento"), ("Crecimiento en porcentaje", "is_percent_growth"));
    }

    private async Task DetalleDiagramaAsync(
        SqlConnection conexionSql,
        string? nombre,
        ExploradorDetalleResponse respuesta,
        CancellationToken ct)
    {
        var filas = await LeerFilasAsync(
            conexionSql,
            "SELECT name AS nombre, CAST(diagram_id AS nvarchar(20)) AS id, CAST(version AS nvarchar(20)) AS version, CAST(DATALENGTH(definition) AS nvarchar(20)) AS bytes FROM sysdiagrams WHERE name = @nombre",
            ct,
            ("@nombre", nombre ?? string.Empty));
        AgregarLineas(filas, respuesta, ("Diagrama", "nombre"), ("Id", "id"), ("Versión", "version"), ("Bytes de la definición", "bytes"));
    }

    private async Task DetalleQueryStoreAsync(
        SqlConnection conexionSql,
        ExploradorDetalleResponse respuesta,
        CancellationToken ct)
    {
        var filas = await LeerFilasAsync(
            conexionSql,
            """
            SELECT actual_state_desc AS estado_actual, desired_state_desc AS estado_deseado, is_read_only AS solo_lectura,
                interval_length_minutes AS intervalo_min, stale_query_threshold_days AS dias_obsoletos,
                size_based_cleanup_mode_desc AS limpieza, CAST(size_based_cleanup_percent AS nvarchar(30)) AS porcentaje_limpieza,
                CAST(max_storage_size_mb AS nvarchar(30)) AS tamano_max_mb, flush_interval_minutes AS vaciado_min, query_capture_mode_desc AS captura
            FROM sys.database_query_store_options
            """,
            ct);
        AgregarLineas(filas, respuesta,
            ("Estado actual", "estado_actual"), ("Estado deseado", "estado_deseado"), ("Solo lectura", "solo_lectura"),
            ("Intervalo (min.)", "intervalo_min"), ("Días para considerar obsoleta", "dias_obsoletos"),
            ("Modo de limpieza", "limpieza"), ("Porcentaje de limpieza", "porcentaje_limpieza"),
            ("Tamaño máximo (MB)", "tamano_max_mb"), ("Vaciado (min.)", "vaciado_min"), ("Modo de captura", "captura"));
    }

    private async Task DetalleLoginAsync(
        SqlConnection conexionSql,
        string? nombre,
        ExploradorDetalleResponse respuesta,
        CancellationToken ct)
    {
        var filas = await LeerFilasAsync(
            conexionSql,
            """
            SELECT sp.name AS nombre, sp.type_desc AS tipo, sp.default_database_name AS base_predeterminada,
                CONVERT(nvarchar(30), sp.create_date, 120) AS creado, sl.is_disabled AS deshabilitado
            FROM sys.server_principals sp
            LEFT JOIN sys.sql_logins sl ON sl.principal_id = sp.principal_id
            WHERE sp.name = @nombre
            """,
            ct,
            ("@nombre", nombre ?? string.Empty));
        AgregarLineas(filas, respuesta, ("Login", "nombre"), ("Tipo", "tipo"), ("Base por defecto", "base_predeterminada"), ("Creado", "creado"), ("Deshabilitado", "deshabilitado"));

        var filasRoles = await LeerFilasAsync(
            conexionSql,
            """
            SELECT r.name AS rol
            FROM sys.server_role_members m
            JOIN sys.server_principals u ON u.principal_id = m.member_principal_id
            JOIN sys.server_principals r ON r.principal_id = m.role_principal_id
            WHERE u.name = @nombre
            ORDER BY r.name
            """,
            ct,
            ("@nombre", nombre ?? string.Empty));
        foreach (var fila in filasRoles)
        {
            respuesta.Lineas.Add(new ExploradorLineaResponse { Etiqueta = "Rol de servidor", Valor = Texto(fila, "rol") });
        }
    }

    private async Task DetalleRolServidorAsync(
        SqlConnection conexionSql,
        string? nombre,
        ExploradorDetalleResponse respuesta,
        CancellationToken ct)
    {
        var filas = await LeerFilasAsync(
            conexionSql,
            """
            SELECT m2.name AS miembro
            FROM sys.server_role_members m
            JOIN sys.server_principals r ON r.principal_id = m.role_principal_id
            JOIN sys.server_principals m2 ON m2.principal_id = m.member_principal_id
            WHERE r.name = @nombre
            ORDER BY m2.name
            """,
            ct,
            ("@nombre", nombre ?? string.Empty));
        foreach (var fila in filas)
        {
            respuesta.Lineas.Add(new ExploradorLineaResponse { Etiqueta = "Miembro", Valor = Texto(fila, "miembro") });
        }

        if (respuesta.Lineas.Count == 0)
        {
            respuesta.Aviso = "No se pudieron leer los miembros del rol.";
        }
    }

    private async Task DetalleServidorVinculadoAsync(
        SqlConnection conexionSql,
        string? nombre,
        ExploradorDetalleResponse respuesta,
        CancellationToken ct)
    {
        var filas = await LeerFilasAsync(
            conexionSql,
            """
            SELECT name AS nombre, provider_name AS proveedor, product, data_source AS origen, catalog AS catalogo,
                CAST(is_linked AS nvarchar(1)) AS es_vinculado, CAST(is_remote_login_enabled AS nvarchar(1)) AS login_remoto
            FROM sys.servers
            WHERE name = @nombre
            """,
            ct,
            ("@nombre", nombre ?? string.Empty));
        AgregarLineas(filas, respuesta, ("Servidor vinculado", "nombre"), ("Proveedor", "proveedor"), ("Producto", "product"), ("Origen (data source)", "origen"), ("Catálogo", "catalogo"), ("Es vinculado", "es_vinculado"), ("Login remoto habilitado", "login_remoto"));
    }

    private async Task DetalleEndpointAsync(
        SqlConnection conexionSql,
        string? nombre,
        ExploradorDetalleResponse respuesta,
        CancellationToken ct)
    {
        var filas = await LeerFilasAsync(
            conexionSql,
            """
            SELECT e.name AS nombre, e.protocol_desc AS protocolo, e.type_desc AS tipo, e.state_desc AS estado,
                e.port AS puerto, e.is_admin_endpoint AS es_admin
            FROM sys.endpoints e
            WHERE e.name = @nombre
            """,
            ct,
            ("@nombre", nombre ?? string.Empty));
        AgregarLineas(filas, respuesta, ("Endpoint", "nombre"), ("Protocolo", "protocolo"), ("Tipo", "tipo"), ("Estado", "estado"), ("Puerto", "puerto"), ("Es de administración", "es_admin"));
    }

    private async Task DetalleDisparadorServidorAsync(
        SqlConnection conexionSql,
        string? nombre,
        long? objectId,
        ExploradorDetalleResponse respuesta,
        CancellationToken ct)
    {
        var oid = objectId;
        if (oid is null && !string.IsNullOrWhiteSpace(nombre))
        {
            var filas = await LeerFilasAsync(
                conexionSql,
                "SELECT CAST(object_id AS bigint) AS oid FROM sys.server_triggers WHERE name = @nombre",
                ct,
                ("@nombre", nombre));
            oid = filas.Count > 0 ? Numero(filas[0], "oid") : null;
        }

        if (oid is null)
        {
            respuesta.Aviso = "No se encontró el disparador de servidor.";
            return;
        }

        var filasEventos = await LeerFilasAsync(
            conexionSql,
            """
            SELECT CAST(event_type_id AS nvarchar(20)) AS evento
            FROM sys.server_trigger_events ste
            WHERE ste.object_id = @oid
            ORDER BY event_type_id
            """,
            ct,
            ("@oid", oid.Value));
        foreach (var fila in filasEventos)
        {
            respuesta.Lineas.Add(new ExploradorLineaResponse { Etiqueta = "Tipo de evento (id)", Valor = Texto(fila, "evento") });
        }

        respuesta.Definicion = await LeerEscalarTextoAsync(
            conexionSql,
            "SELECT CAST(OBJECT_DEFINITION(@oid) AS nvarchar(max))",
            ct,
            ("@oid", oid.Value));
    }

    private async Task DetalleAuditoriaAsync(
        SqlConnection conexionSql,
        string? nombre,
        ExploradorDetalleResponse respuesta,
        CancellationToken ct)
    {
        var filas = await LeerFilasAsync(
            conexionSql,
            """
            SELECT name AS nombre, desired_state_desc AS estado_deseado, queue_delay AS retardo_cola,
                on_failure_desc AS al_fallar, audit_file_max_size AS max_archivo_mb, audit_file_max_rollover_files AS max_archivos
            FROM sys.server_audits
            WHERE name = @nombre
            """,
            ct,
            ("@nombre", nombre ?? string.Empty));
        AgregarLineas(filas, respuesta, ("Auditoría", "nombre"), ("Estado deseado", "estado_deseado"), ("Retardo de cola (ms)", "retardo_cola"), ("Al fallar", "al_fallar"), ("Tamaño máx. de archivo (MB)", "max_archivo_mb"), ("Archivos de rotación máx.", "max_archivos"));
    }

    private async Task DetalleSesionXEventAsync(
        SqlConnection conexionSql,
        string? nombre,
        ExploradorDetalleResponse respuesta,
        CancellationToken ct)
    {
        var filas = await LeerFilasAsync(
            conexionSql,
            """
            SELECT s.name AS nombre, CONVERT(nvarchar(30), s.create_time, 120) AS creada, CAST(t.total_events AS nvarchar(30)) AS eventos
            FROM sys.dm_xe_sessions s
            LEFT JOIN (SELECT d.name, COUNT(*) AS total_events FROM sys.dm_xe_session_targets st JOIN sys.dm_xe_sessions d ON d.address = st.event_session_address GROUP BY d.name) t ON t.name = s.name
            WHERE s.name = @nombre
            """,
            ct,
            ("@nombre", nombre ?? string.Empty));
        AgregarLineas(filas, respuesta, ("Sesión", "nombre"), ("Creada", "creada"), ("Destinos", "eventos"));

        var filasDestinos = await LeerFilasAsync(
            conexionSql,
            """
            SELECT st.target_name AS destino
            FROM sys.dm_xe_session_targets st
            JOIN sys.dm_xe_sessions s ON s.address = st.event_session_address
            WHERE s.name = @nombre
            """,
            ct,
            ("@nombre", nombre ?? string.Empty));
        foreach (var fila in filasDestinos)
        {
            respuesta.Lineas.Add(new ExploradorLineaResponse { Etiqueta = "Destino", Valor = Texto(fila, "destino") });
        }
    }

    private async Task DetalleOpcionAsync(
        SqlConnection conexionSql,
        string? nombre,
        ExploradorDetalleResponse respuesta,
        CancellationToken ct)
    {
        var filas = await LeerFilasAsync(
            conexionSql,
            """
            SELECT name AS nombre, CAST(value AS nvarchar(30)) AS valor_configurado, CAST(value_in_use AS nvarchar(30)) AS valor_en_uso,
                CAST(minimum AS nvarchar(30)) AS minimo, CAST(maximum AS nvarchar(30)) AS maximo
            FROM sys.configurations
            WHERE name = @nombre
            """,
            ct,
            ("@nombre", nombre ?? string.Empty));
        AgregarLineas(filas, respuesta, ("Opción", "nombre"), ("Valor configurado", "valor_configurado"), ("Valor en uso", "valor_en_uso"), ("Mínimo", "minimo"), ("Máximo", "maximo"));
    }

    private async Task DetalleGrupoDisponibilidadAsync(
        SqlConnection conexionSql,
        string? nombre,
        ExploradorDetalleResponse respuesta,
        CancellationToken ct)
    {
        var filas = await LeerFilasAsync(
            conexionSql,
            """
            SELECT ar.replica_server_name AS replica, ar.availability_mode_desc AS modo, ar.failover_mode_desc AS modo_conmutacion
            FROM sys.availability_groups ag
            JOIN sys.availability_replicas ar ON ar.group_id = ag.group_id
            WHERE ag.name = @nombre
            ORDER BY ar.replica_server_name
            """,
            ct,
            ("@nombre", nombre ?? string.Empty));
        foreach (var fila in filas)
        {
            respuesta.Lineas.Add(new ExploradorLineaResponse
            {
                Etiqueta = "Réplica",
                Valor = Texto(fila, "replica") + " · " + Texto(fila, "modo") + " · " + Texto(fila, "modo_conmutacion")
            });
        }

        if (respuesta.Lineas.Count == 0)
        {
            respuesta.Aviso = "No se encontraron réplicas para este grupo.";
        }
    }

    private async Task DetalleSesionActivaAsync(
        SqlConnection conexionSql,
        long? objectId,
        string? nombre,
        ExploradorDetalleResponse respuesta,
        CancellationToken ct)
    {
        var sesion = objectId;
        if (sesion is null && !string.IsNullOrWhiteSpace(nombre))
        {
            var primeras = nombre.Split('·')[0].Trim();
            if (long.TryParse(primeras, NumberStyles.Integer, CultureInfo.InvariantCulture, out var parsed))
            {
                sesion = parsed;
            }
        }

        if (sesion is null)
        {
            respuesta.Aviso = "No se identificó la sesión.";
            return;
        }

        var filas = await LeerFilasAsync(
            conexionSql,
            """
            SELECT s.session_id AS spid, s.login_name AS login, ISNULL(DB_NAME(s.database_id), N'') AS base,
                s.status, s.program_name AS programa, s.host_name AS equipo,
                CAST(s.cpu_time AS nvarchar(30)) AS cpu_ms, CAST(s.memory_usage AS nvarchar(30)) AS memoria_kb,
                ISNULL(s.last_wait_type, N'') AS ultima_espera, CONVERT(nvarchar(30), s.login_time, 120) AS inicio_sesion
            FROM sys.dm_exec_sessions s
            WHERE s.session_id = @sid
            """,
            ct,
            ("@sid", sesion.Value));
        AgregarLineas(filas, respuesta,
            ("SPID", "spid"), ("Login", "login"), ("Base", "base"), ("Estado", "status"),
            ("Programa", "programa"), ("Equipo", "equipo"), ("CPU (ms)", "cpu_ms"), ("Memoria (KB)", "memoria_kb"),
            ("Última espera", "ultima_espera"), ("Inicio de sesión", "inicio_sesion"));

        var filasPeticion = await LeerFilasAsync(
            conexionSql,
            """
            SELECT r.command AS comando, r.status AS estado, CAST(r.cpu_time AS nvarchar(30)) AS cpu_ms,
                CAST(r.total_elapsed_time AS nvarchar(30)) AS transcurrido_ms, r.wait_type AS espera_actual,
                CAST(r.blocking_session_id AS nvarchar(20)) AS bloqueando_a, CAST(r.reads AS nvarchar(30)) AS lecturas,
                CAST(r.writes AS nvarchar(30)) AS escrituras
            FROM sys.dm_exec_requests r
            WHERE r.session_id = @sid
            """,
            ct,
            ("@sid", sesion.Value));
        AgregarLineas(filasPeticion, respuesta,
            ("Comando", "comando"), ("Estado de la petición", "estado"), ("CPU de la petición (ms)", "cpu_ms"),
            ("Transcurrido (ms)", "transcurrido_ms"), ("Espera actual", "espera_actual"), ("Bloqueando a SPID", "bloqueando_a"),
            ("Lecturas", "lecturas"), ("Escrituras", "escrituras"));
    }

    private async Task DetalleTrabajoAgenteAsync(
        SqlConnection conexionSql,
        string? nombre,
        ExploradorDetalleResponse respuesta,
        CancellationToken ct)
    {
        var filas = await LeerFilasAsync(
            conexionSql,
            """
            SELECT name AS nombre, CAST(enabled AS nvarchar(1)) AS habilitado,
                CONVERT(nvarchar(30), date_created, 120) AS creado,
                CONVERT(nvarchar(30), date_modified, 120) AS modificado,
                ISNULL(description, N'') AS descripcion
            FROM msdb.dbo.sysjobs
            WHERE name = @nombre
            """,
            ct,
            ("@nombre", nombre ?? string.Empty));
        AgregarLineas(filas, respuesta, ("Trabajo", "nombre"), ("Habilitado", "habilitado"), ("Creado", "creado"), ("Modificado", "modificado"), ("Descripción", "descripcion"));

        var filasPasos = await LeerFilasAsync(
            conexionSql,
            """
            SELECT js.step_id AS paso, js.step_name AS nombre, js.subsystem AS subsistema, ISNULL(js.database_name, N'') AS base
            FROM msdb.dbo.sysjobsteps js
            JOIN msdb.dbo.sysjobs j ON j.job_id = js.job_id
            WHERE j.name = @nombre
            ORDER BY js.step_id
            """,
            ct,
            ("@nombre", nombre ?? string.Empty));
        foreach (var fila in filasPasos)
        {
            respuesta.Lineas.Add(new ExploradorLineaResponse
            {
                Etiqueta = "Paso " + Texto(fila, "paso"),
                Valor = Texto(fila, "nombre") + " · " + Texto(fila, "subsistema") + (Texto(fila, "base").Length > 0 ? " · " + Texto(fila, "base") : string.Empty)
            });
        }
    }

    private async Task<ErrorOr<(SqlConexion Conexion, string Cadena, string BaseDestino)>> AbrirParaCategoriaAsync(
        long idConexion,
        string ambito,
        string? baseDatos,
        string categoria,
        CancellationToken ct)
    {
        var consulta = ConsultaLista(ambito, categoria);
        var catalogo = consulta?.Catalogo ?? "base";
        var destino = catalogo switch
        {
            "master" => "master",
            "msdb" => "msdb",
            _ => baseDatos
        };
        return await AbrirAsync(idConexion, destino, ct);
    }

    private async Task<ErrorOr<(SqlConexion Conexion, string Cadena, string BaseDestino)>> AbrirAsync(
        long idConexion,
        string? baseDestino,
        CancellationToken ct)
    {
        var conexion = await _archivo.ObtenerAsync(idConexion, ct);
        if (conexion is null)
        {
            return CommonErrors.NotFound("SqlConexion", idConexion.ToString());
        }

        if (!conexion.Activo)
        {
            return Error.Failure("Sql.ConexionInactiva", "La conexión está inactiva. Actívala en Configuración → SQL → Conexiones.");
        }

        var destino = string.IsNullOrWhiteSpace(baseDestino) ? conexion.BaseDatos : baseDestino.Trim();
        if (!EsNombreBaseValido(destino))
        {
            return CommonErrors.Validation("baseDatos", "El nombre de la base de datos no es válido.");
        }

        var acceso = conexion.Accesos.FirstOrDefault(a => a.Tipo == SqlAcceso.TipoLectura);
        if (acceso is null)
        {
            return Error.Failure(
                "Sql.SinCredencial",
                "La conexión no tiene credencial de lectura en la bóveda. Captúrala en Configuración → SQL → Conexiones.");
        }

        return (conexion, ConstruirCadena(conexion.Servidor, conexion.Puerto, destino, acceso.Usuario, acceso.Contrasena), destino);
    }

    private static (string Catalogo, string Sql)? ConsultaLista(string ambito, string categoria)
    {
        if (ambito == "servidor")
        {
            return categoria switch
            {
                "logins" => ("master", """
                    SELECT N'' AS esquema, name AS nombre, type_desc AS tipo,
                        N'Base pred.: ' + ISNULL(default_database_name, N'(ninguna)') + N' · ' + CONVERT(nvarchar(30), create_date, 120) AS detalle,
                        CAST(principal_id AS bigint) AS oid
                    FROM sys.server_principals
                    WHERE type IN ('S','U','G','C','K') AND principal_id > 1
                    ORDER BY name
                    """),
                "roles-servidor" => ("master", """
                    SELECT N'' AS esquema, name AS nombre, N'Rol de servidor' AS tipo, N'' AS detalle,
                        CAST(principal_id AS bigint) AS oid
                    FROM sys.server_principals
                    WHERE type = 'R'
                    ORDER BY name
                    """),
                "servidores-vinculados" => ("master", """
                    SELECT N'' AS esquema, name AS nombre, provider_name AS tipo,
                        ISNULL(product, N'') + N' · ' + ISNULL(data_source, N'') AS detalle,
                        CAST(server_id AS bigint) AS oid
                    FROM sys.servers
                    WHERE server_id <> 0
                    ORDER BY name
                    """),
                "endpoints" => ("master", """
                    SELECT N'' AS esquema, name AS nombre, protocol_desc AS tipo, state_desc AS detalle,
                        CAST(endpoint_id AS bigint) AS oid
                    FROM sys.endpoints
                    ORDER BY name
                    """),
                "disparadores-servidor" => ("master", """
                    SELECT N'' AS esquema, name AS nombre, N'Disparador de servidor' AS tipo,
                        CONVERT(nvarchar(30), create_date, 120) AS detalle,
                        CAST(object_id AS bigint) AS oid
                    FROM sys.server_triggers
                    ORDER BY name
                    """),
                "auditorias" => ("master", """
                    SELECT N'' AS esquema, name AS nombre, N'Auditoría de servidor' AS tipo, desired_state_desc AS detalle,
                        CAST(audit_id AS bigint) AS oid
                    FROM sys.server_audits
                    ORDER BY name
                    """),
                "sesiones-xevent" => ("master", """
                    SELECT N'' AS esquema, name AS nombre, N'Sesión de XEvents' AS tipo,
                        CONVERT(nvarchar(30), create_time, 120) AS detalle,
                        NULL AS oid
                    FROM sys.dm_xe_sessions
                    ORDER BY name
                    """),
                "opciones-configuracion" => ("master", """
                    SELECT N'' AS esquema, name AS nombre, N'Opción de configuración' AS tipo,
                        N'Valor en uso: ' + CAST(value_in_use AS nvarchar(30)) + N' · Mín ' + CAST(minimum AS nvarchar(30)) + N' · Máx ' + CAST(maximum AS nvarchar(30)) AS detalle,
                        CAST(config_id AS bigint) AS oid
                    FROM sys.configurations
                    ORDER BY name
                    """),
                "grupos-disponibilidad" => ("master", """
                    SELECT N'' AS esquema, name AS nombre, N'Grupo de disponibilidad' AS tipo,
                        CAST(group_id AS nvarchar(64)) AS detalle,
                        NULL AS oid
                    FROM sys.availability_groups
                    ORDER BY name
                    """),
                "sesiones-activas" => ("master", """
                    SELECT N'' AS esquema,
                        CAST(session_id AS nvarchar(20)) + N' · ' + login_name AS nombre,
                        ISNULL(DB_NAME(database_id), N'') AS tipo,
                        status + N' · CPU ' + CAST(cpu_time AS nvarchar(20)) + N' · Memoria ' + CAST(memory_usage AS nvarchar(20)) + N'KB · Espera: ' + ISNULL(wait_type, N'') + N' · ' + program_name + N' · ' + host_name AS detalle,
                        CAST(session_id AS bigint) AS oid
                    FROM sys.dm_exec_sessions
                    WHERE session_id > 50
                    ORDER BY session_id
                    """),
                "trabajos-agente" => ("msdb", """
                    SELECT N'' AS esquema, name AS nombre, N'Trabajo de SQL Server Agent' AS tipo,
                        N'Habilitado: ' + CAST(enabled AS nvarchar(1)) + N' · Creado: ' + CONVERT(nvarchar(30), date_created, 120) AS detalle,
                        NULL AS oid
                    FROM msdb.dbo.sysjobs
                    ORDER BY name
                    """),
                _ => null
            };
        }

        return categoria switch
        {
            "diagramas" => ("base", """
                SELECT N'dbo' AS esquema, name AS nombre, N'Diagrama de base de datos' AS tipo,
                    N'Diagrama ' + CAST(diagram_id AS nvarchar(20)) AS detalle,
                    CAST(diagram_id AS bigint) AS oid
                FROM sysdiagrams
                ORDER BY name
                """),
            "tablas" => ("base", ConsultaObjetos("U")),
            "tablas-sistema" => ("base", ConsultaObjetos("S")),
            "vistas" => ("base", ConsultaObjetos("V")),
            "recursos-externos" => ("base", """
                SELECT N'' AS esquema, name AS nombre, N'Fuente de datos externa' AS tipo, ISNULL(location, N'') AS detalle, NULL AS oid
                FROM sys.external_data_sources
                UNION ALL
                SELECT N'' AS esquema, name AS nombre, N'Elastic pool' AS tipo, N'' AS detalle, NULL AS oid
                FROM sys.elastic_pools
                ORDER BY nombre
                """),
            "sinonimos" => ("base", ConsultaObjetos("SN")),
            "procedimientos" => ("base", ConsultaObjetos("P", "X")),
            "funciones" => ("base", ConsultaObjetos("FN", "FS", "FT", "IF", "TF")),
            "disparadores" => ("base", """
                SELECT s.name AS esquema, t.name AS nombre, N'Disparador' AS tipo,
                    (SELECT s2.name + N'.' + o2.name FROM sys.objects o2 JOIN sys.schemas s2 ON s2.schema_id = o2.schema_id WHERE o2.object_id = t.parent_id) AS detalle,
                    CAST(t.object_id AS bigint) AS oid
                FROM sys.triggers t
                JOIN sys.schemas s ON s.schema_id = t.schema_id
                WHERE t.is_ms_shipped = 0
                ORDER BY s.name, t.name
                """),
            "tipos" => ("base", """
                SELECT s.name AS esquema, t.name AS nombre, N'Tipo definido por el usuario' AS tipo,
                    (SELECT st.name FROM sys.types st WHERE st.user_type_id = t.system_type_id) AS detalle,
                    CAST(t.user_type_id AS bigint) AS oid
                FROM sys.types t
                JOIN sys.schemas s ON s.schema_id = t.schema_id
                WHERE t.is_user_defined = 1 AND t.user_type_id > 255
                ORDER BY s.name, t.name
                """),
            "secuencias" => ("base", """
                SELECT s.name AS esquema, sq.name AS nombre, N'Secuencia' AS tipo,
                    N'Inicio ' + CAST(sq.start_value AS nvarchar(40)) + N' · Incremento ' + CAST(sq.increment AS nvarchar(40)) AS detalle,
                    CAST(sq.object_id AS bigint) AS oid
                FROM sys.sequences sq
                JOIN sys.objects o ON o.object_id = sq.object_id
                JOIN sys.schemas s ON s.schema_id = o.schema_id
                ORDER BY s.name, sq.name
                """),
            "esquemas" => ("base", """
                SELECT N'' AS esquema, sc.name AS nombre, N'Esquema' AS tipo,
                    N'Propietario: ' + ISNULL(dp.name, N'') AS detalle,
                    CAST(sc.schema_id AS bigint) AS oid
                FROM sys.schemas sc
                LEFT JOIN sys.database_principals dp ON dp.principal_id = sc.principal_id
                ORDER BY sc.name
                """),
            "usuarios" => ("base", """
                SELECT N'' AS esquema, name AS nombre, type_desc AS tipo,
                    N'Esquema pred.: ' + ISNULL(default_schema_name, N'(ninguno)') AS detalle,
                    CAST(principal_id AS bigint) AS oid
                FROM sys.database_principals
                WHERE principal_id >= 1 AND is_fixed_role = 0 AND type IN ('S','U','G','K','X','C')
                ORDER BY name
                """),
            "roles-db" => ("base", """
                SELECT N'' AS esquema, name AS nombre, N'Rol de base de datos' AS tipo, N'' AS detalle,
                    CAST(principal_id AS bigint) AS oid
                FROM sys.database_principals
                WHERE type = 'R' AND principal_id >= 1
                ORDER BY name
                """),
            "certificados" => ("base", """
                SELECT N'' AS esquema, name AS nombre, N'Certificado' AS tipo,
                    CONVERT(nvarchar(30), expiry_date, 120) AS detalle,
                    CAST(certificate_id AS bigint) AS oid
                FROM sys.certificates
                ORDER BY name
                """),
            "almacenamiento" => ("base", """
                SELECT N'' AS esquema, name AS nombre, type_desc AS tipo,
                    CAST(size * 8 / 1024 AS nvarchar(30)) + N' MB · ' + physical_name AS detalle,
                    CAST(file_id AS bigint) AS oid
                FROM sys.database_files
                ORDER BY file_id
                """),
            "query-store" => ("base", """
                SELECT N'' AS esquema, DB_NAME() AS nombre, N'Query Store' AS tipo,
                    N'Estado: ' + actual_state_desc + N' · Solo lectura: ' + CAST(is_read_only AS nvarchar(1)) AS detalle,
                    NULL AS oid
                FROM sys.database_query_store_options
                """),
            "service-broker" => ("base", """
                SELECT s.name AS esquema, q.name AS nombre, N'Cola de Service Broker' AS tipo, N'' AS detalle,
                    NULL AS oid
                FROM sys.service_queues q
                JOIN sys.schemas s ON s.schema_id = q.schema_id
                UNION ALL
                SELECT N'' AS esquema, svc.name AS nombre, N'Servicio de Service Broker' AS tipo, svc.service_queue_name AS detalle, NULL AS oid
                FROM sys.services svc
                ORDER BY nombre
                """),
            _ => null
        };
    }

    private static string ConsultaObjetos(params string[] tipos)
    {
        var lista = string.Join(",", tipos.Select(tipo => $"'{tipo}'"));
        return $$"""
            SELECT s.name AS esquema, o.name AS nombre, o.type_desc AS tipo,
                CONVERT(nvarchar(30), o.create_date, 120) AS detalle,
                CAST(o.object_id AS bigint) AS oid
            FROM sys.objects o
            JOIN sys.schemas s ON s.schema_id = o.schema_id
            WHERE o.is_ms_shipped = 0 AND o.type IN ({{lista}})
            ORDER BY s.name, o.name
            """;
    }

    private async Task<long?> ResolverOidAsync(
        SqlConnection conexionSql,
        string esquema,
        string nombre,
        CancellationToken ct)
    {
        var filas = await LeerFilasAsync(
            conexionSql,
            """
            SELECT TOP 1 CAST(o.object_id AS bigint) AS oid
            FROM sys.objects o
            JOIN sys.schemas s ON s.schema_id = o.schema_id
            WHERE o.name = @nombre AND (@esquema = N'' OR s.name = @esquema)
            ORDER BY o.object_id
            """,
            ct,
            ("@nombre", nombre), ("@esquema", esquema));
        return filas.Count > 0 ? Numero(filas[0], "oid") : null;
    }

    private static async Task<List<ExploradorItemResponse>> LeerItemsAsync(
        SqlConnection conexionSql,
        string sql,
        CancellationToken ct)
    {
        var filas = await LeerFilasAsync(conexionSql, sql, ct);
        return filas.Select(fila => new ExploradorItemResponse
        {
            Esquema = Texto(fila, "esquema"),
            Nombre = Texto(fila, "nombre"),
            Tipo = Texto(fila, "tipo"),
            Detalle = Texto(fila, "detalle"),
            ObjectId = Numero(fila, "oid")
        }).ToList();
    }

    private static async Task<List<Dictionary<string, object?>>> LeerFilasAsync(
        SqlConnection conexionSql,
        string sql,
        CancellationToken ct,
        params (string Nombre, object Valor)[] parametros)
    {
        await using var comando = new SqlCommand(sql, conexionSql) { CommandTimeout = TiempoLimiteSegundos };
        foreach (var (nombre, valor) in parametros)
        {
            comando.Parameters.AddWithValue(nombre, valor);
        }

        var filas = new List<Dictionary<string, object?>>();
        await using var lector = await comando.ExecuteReaderAsync(ct);
        while (await lector.ReadAsync(ct))
        {
            var fila = new Dictionary<string, object?>(StringComparer.OrdinalIgnoreCase);
            for (var i = 0; i < lector.FieldCount; i++)
            {
                fila[lector.GetName(i)] = lector.IsDBNull(i) ? null : lector.GetValue(i);
            }

            filas.Add(fila);
        }

        return filas;
    }

    private static async Task<string> LeerEscalarTextoAsync(
        SqlConnection conexionSql,
        string sql,
        CancellationToken ct,
        params (string Nombre, object Valor)[] parametros)
    {
        await using var comando = new SqlCommand(sql, conexionSql) { CommandTimeout = TiempoLimiteSegundos };
        foreach (var (nombre, valor) in parametros)
        {
            comando.Parameters.AddWithValue(nombre, valor);
        }

        var resultado = await comando.ExecuteScalarAsync(ct);
        return resultado is null or DBNull ? string.Empty : Convert.ToString(resultado, CultureInfo.InvariantCulture) ?? string.Empty;
    }

    private static void AgregarLineas(
        List<Dictionary<string, object?>> filas,
        ExploradorDetalleResponse respuesta,
        params (string Etiqueta, string Columna)[] columnas)
    {
        if (filas.Count == 0)
        {
            return;
        }

        var fila = filas[0];
        foreach (var (etiqueta, columna) in columnas)
        {
            var valor = Texto(fila, columna);
            if (valor.Length > 0)
            {
                respuesta.Lineas.Add(new ExploradorLineaResponse { Etiqueta = etiqueta, Valor = valor });
            }
        }
    }

    private static string Texto(Dictionary<string, object?> fila, string columna)
    {
        if (!fila.TryGetValue(columna, out var valor) || valor is null or DBNull)
        {
            return string.Empty;
        }

        return valor switch
        {
            DateTime fecha => fecha.ToString("yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture),
            byte[] bytes => $"(binario {bytes.Length} bytes)",
            _ => Convert.ToString(valor, CultureInfo.InvariantCulture) ?? string.Empty
        };
    }

    private static long? Numero(Dictionary<string, object?> fila, string columna)
    {
        if (!fila.TryGetValue(columna, out var valor) || valor is null or DBNull)
        {
            return null;
        }

        return valor switch
        {
            long numero => numero,
            int numero => numero,
            short numero => numero,
            _ => long.TryParse(Convert.ToString(valor, CultureInfo.InvariantCulture), NumberStyles.Integer, CultureInfo.InvariantCulture, out var parsed) ? parsed : null
        };
    }

    private static string NormalizarAmbito(string? ambito)
        => string.Equals((ambito ?? string.Empty).Trim(), "servidor", StringComparison.OrdinalIgnoreCase) ? "servidor" : "base";

    private static bool EsNombreBaseValido(string nombre)
        => !string.IsNullOrWhiteSpace(nombre)
           && Regex.IsMatch(nombre.Trim(), @"^[\p{L}0-9_][\p{L}0-9_ \-]{0,127}$");

    private static string EntreCorchetes(string nombre)
        => (nombre ?? string.Empty).Replace("]", "]]");

    private static string ConstruirCadena(string servidor, int puerto, string baseDatos, string usuario, string contrasena)
    {
        var constructor = new SqlConnectionStringBuilder
        {
            DataSource = puerto == 1433 ? servidor : $"{servidor},{puerto}",
            InitialCatalog = baseDatos,
            UserID = usuario,
            Password = contrasena,
            TrustServerCertificate = true,
            ConnectTimeout = 15,
            ApplicationName = "Lefarma SQL Explorador"
        };

        return constructor.ConnectionString;
    }

    private static string Recortar(string texto, int maximo)
        => texto.Length <= maximo ? texto : texto[..maximo];
}
