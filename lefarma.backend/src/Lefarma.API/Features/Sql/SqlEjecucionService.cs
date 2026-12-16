using System.Globalization;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using ErrorOr;
using Lefarma.API.Domain.Entities.Sql;
using Lefarma.API.Features.Sql.DTOs;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Shared.Errors;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace Lefarma.API.Features.Sql;

public sealed class SqlEjecucionService : ISqlEjecucionService
{
    private const int TiempoLimiteLecturaSegundos = 60;
    private const int TiempoLimiteLoteSegundos = 300;
    private const int MaximoFilas = 1000;

    private readonly SqlConexionesArchivo _archivo;
    private readonly ILogger<SqlEjecucionService> _logger;

    public SqlEjecucionService(
        SqlConexionesArchivo archivo,
        ILogger<SqlEjecucionService> logger)
    {
        _archivo = archivo;
        _logger = logger;
    }

    public async Task<ErrorOr<ResultadoLoteSql>> EjecutarLoteAsync(
        SqlConsulta consulta,
        string sql,
        CancellationToken ct = default)
    {
        var credencial = await ObtenerCredencialesAsync(
            consulta.IdConexion,
            SqlAcceso.TipoEjecucion,
            ct);
        if (credencial.IsError)
        {
            return credencial.Errors;
        }

        var cadena = ConstruirCadena(
            consulta.Servidor,
            consulta.Puerto,
            consulta.BaseDatos,
            credencial.Value.Usuario,
            credencial.Value.Contrasena);

        return await EjecutarLoteConCadenaAsync(cadena, sql, consulta.Codigo, ct);
    }

    public async Task<ErrorOr<ResultadoLoteSql>> EjecutarLoteEnConexionAsync(
        long idConexion,
        string tipoAcceso,
        string sql,
        CancellationToken ct = default)
    {
        var conexion = await _archivo.ObtenerAsync(idConexion, ct);
        if (conexion is null)
        {
            return CommonErrors.NotFound("SqlConexion", idConexion.ToString());
        }

        var credencial = await ObtenerCredencialesAsync(idConexion, tipoAcceso, ct);
        if (credencial.IsError)
        {
            return credencial.Errors;
        }

        var cadena = ConstruirCadena(
            conexion.Servidor,
            conexion.Puerto,
            conexion.BaseDatos,
            credencial.Value.Usuario,
            credencial.Value.Contrasena);

        return await EjecutarLoteConCadenaAsync(cadena, sql, conexion.Nombre, ct);
    }

    public async Task<ErrorOr<PruebaConexionResponse>> ProbarConexionAsync(
        long idConexion,
        string tipoAcceso,
        CancellationToken ct = default)
    {
        var conexion = await _archivo.ObtenerAsync(idConexion, ct);
        if (conexion is null)
        {
            return CommonErrors.NotFound("SqlConexion", idConexion.ToString());
        }

        var tipo = NormalizarTipo(tipoAcceso);
        if (tipo is null)
        {
            return CommonErrors.Validation("tipo", "El tipo de acceso debe ser 'lectura' o 'ejecucion'.");
        }

        var credencial = await ObtenerCredencialesAsync(idConexion, tipo, ct);
        if (credencial.IsError)
        {
            return new PruebaConexionResponse
            {
                Ok = false,
                Tipo = tipo,
                Mensaje = credencial.FirstError.Description,
                FechaUtc = DateTime.UtcNow
            };
        }

        var cadena = ConstruirCadena(
            conexion.Servidor,
            conexion.Puerto,
            conexion.BaseDatos,
            credencial.Value.Usuario,
            credencial.Value.Contrasena);

        try
        {
            await using var conexionSql = new SqlConnection(cadena);
            await conexionSql.OpenAsync(ct);
            await using var comando = new SqlCommand("SELECT 1", conexionSql)
            {
                CommandTimeout = 15
            };
            var valor = await comando.ExecuteScalarAsync(ct);
            var ok = Convert.ToInt32(valor, CultureInfo.InvariantCulture) == 1;

            return new PruebaConexionResponse
            {
                Ok = ok,
                Tipo = tipo,
                Mensaje = ok
                    ? $"Conexión correcta a {conexion.Nombre} ({conexion.BaseDatos}) con el acceso de {tipo}."
                    : "La conexión respondió, pero SELECT 1 no devolvió 1.",
                FechaUtc = DateTime.UtcNow
            };
        }
        catch (Exception ex) when (ex is SqlException or InvalidOperationException)
        {
            _logger.LogWarning(ex, "Falló la prueba de conexión SQL a {Conexion} ({Tipo}).", conexion.Nombre, tipo);

            return new PruebaConexionResponse
            {
                Ok = false,
                Tipo = tipo,
                Mensaje = Recortar(ex.Message, 1000),
                FechaUtc = DateTime.UtcNow
            };
        }
    }

    public async Task<ErrorOr<ConsultaLecturaResponse>> ConsultarLecturaAsync(
        long idConexion,
        ConsultaLecturaRequest request,
        CancellationToken ct = default)
    {
        if (request is null || string.IsNullOrWhiteSpace(request.Proposito) || request.Proposito.Trim().Length < 3)
        {
            return CommonErrors.Validation("proposito", "Debe indicar el propósito de la consulta (mínimo 3 caracteres).");
        }

        var errorValidacion = SqlLecturaValidador.Validar(request.Sql);
        if (errorValidacion is not null)
        {
            return CommonErrors.Validation("sql", errorValidacion);
        }

        var conexion = await _archivo.ObtenerAsync(idConexion, ct);
        if (conexion is null || !conexion.Activo)
        {
            return CommonErrors.NotFound("SqlConexion", idConexion.ToString());
        }

        var credencial = await ObtenerCredencialesAsync(idConexion, SqlAcceso.TipoLectura, ct);
        if (credencial.IsError)
        {
            return credencial.Errors;
        }

        var baseDestino = NombreBaseDestino(request.BaseDatos, conexion.BaseDatos);
        if (baseDestino is null)
        {
            return CommonErrors.Validation("baseDatos", "El nombre de la base de datos no es válido.");
        }

        var maxFilas = Math.Clamp(request.MaxFilas ?? 100, 1, MaximoFilas);
        var cadena = ConstruirCadena(
            conexion.Servidor,
            conexion.Puerto,
            baseDestino,
            credencial.Value.Usuario,
            credencial.Value.Contrasena);

        var respuesta = new ConsultaLecturaResponse { BaseDatos = baseDestino };

        try
        {
            await using var conexionSql = new SqlConnection(cadena);
            await conexionSql.OpenAsync(ct);
            using var transaccion = conexionSql.BeginTransaction();
            await using var comando = new SqlCommand(request.Sql.Trim(), conexionSql, transaccion)
            {
                CommandTimeout = TiempoLimiteLecturaSegundos
            };

            await using var lector = await comando.ExecuteReaderAsync(ct);
            for (var i = 0; i < lector.FieldCount; i++)
            {
                respuesta.Columnas.Add(lector.GetName(i));
            }

            while (await lector.ReadAsync(ct))
            {
                if (respuesta.Filas.Count >= maxFilas)
                {
                    respuesta.Truncado = true;
                    break;
                }

                var fila = new Dictionary<string, object?>(StringComparer.Ordinal);
                for (var i = 0; i < lector.FieldCount; i++)
                {
                    fila[lector.GetName(i)] = ConvertirValor(lector.IsDBNull(i) ? null : lector.GetValue(i));
                }

                respuesta.Filas.Add(fila);
            }

            if (respuesta.Truncado)
            {
                comando.Cancel();
            }

            await lector.CloseAsync();
            transaccion.Rollback();
        }
        catch (Exception ex) when (ex is SqlException or InvalidOperationException)
        {
            _logger.LogWarning(ex, "Falló la consulta de lectura SQL en {Conexion}.", conexion.Nombre);

            return Error.Failure("Sql.LecturaFallida", Recortar(ex.Message, 1000));
        }

        respuesta.TotalFilas = respuesta.Filas.Count;
        _logger.LogInformation(
            "Consulta de lectura SQL en {Conexion}: {Filas} filas. Propósito: {Proposito}",
            conexion.Nombre,
            respuesta.TotalFilas,
            request.Proposito.Trim());

        return respuesta;
    }

    public async Task<ErrorOr<ValidarSintaxisResponse>> ValidarSintaxisAsync(
        long idConexion,
        string? baseDatos,
        string sql,
        CancellationToken ct = default)
    {
        var respuesta = new ValidarSintaxisResponse();
        if (string.IsNullOrWhiteSpace(sql))
        {
            respuesta.Diagnosticos.Add(new DiagnosticoSqlResponse
            {
                Linea = 1,
                Mensaje = "Escribe SQL para validar."
            });
            return respuesta;
        }

        var conexion = await _archivo.ObtenerAsync(idConexion, ct);
        if (conexion is null || !conexion.Activo)
        {
            return CommonErrors.NotFound("SqlConexion", idConexion.ToString());
        }

        var baseDestino = NombreBaseDestino(baseDatos, conexion.BaseDatos);
        if (baseDestino is null)
        {
            return CommonErrors.Validation("baseDatos", "El nombre de la base de datos no es válido.");
        }

        var credencial = await ObtenerCredencialesAsync(idConexion, SqlAcceso.TipoLectura, ct);
        if (credencial.IsError)
        {
            return credencial.Errors;
        }

        var cadena = ConstruirCadena(
            conexion.Servidor,
            conexion.Puerto,
            baseDestino,
            credencial.Value.Usuario,
            credencial.Value.Contrasena);

        var sinGo = Regex.Replace(sql, @"(?im)^[ \t]*GO[ \t]*\r?$", string.Empty);
        var lote = "SET PARSEONLY ON; " + sinGo.TrimEnd() + "\nSET PARSEONLY OFF;";

        try
        {
            await using var conexionSql = new SqlConnection(cadena);
            await conexionSql.OpenAsync(ct);
            await using var comando = new SqlCommand(lote, conexionSql)
            {
                CommandTimeout = 30
            };
            await comando.ExecuteNonQueryAsync(ct);
        }
        catch (SqlException ex)
        {
            foreach (SqlError error in ex.Errors)
            {
                if (error.Number == 111 && Regex.IsMatch(sinGo, @"^\s*(--[^\r\n]*\r?\n\s*)*(CREATE)\b", RegexOptions.IgnoreCase))
                {
                    continue;
                }

                respuesta.Diagnosticos.Add(new DiagnosticoSqlResponse
                {
                    Linea = Math.Max(1, error.LineNumber),
                    Mensaje = Recortar(error.Message, 1000),
                    Numero = error.Number
                });
            }
        }
        catch (Exception ex) when (ex is InvalidOperationException)
        {
            respuesta.Diagnosticos.Add(new DiagnosticoSqlResponse
            {
                Linea = 1,
                Mensaje = Recortar(ex.Message, 1000)
            });
        }

        respuesta.Valido = respuesta.Diagnosticos.Count == 0;
        return respuesta;
    }

    private static string? NombreBaseDestino(string? solicitada, string basePorDefecto)
    {
        var nombre = string.IsNullOrWhiteSpace(solicitada) ? basePorDefecto : solicitada.Trim();
        return Regex.IsMatch(nombre, @"^[\p{L}0-9_][\p{L}0-9_ \-]{0,127}$")
            ? nombre
            : null;
    }

    private async Task<ErrorOr<ResultadoLoteSql>> EjecutarLoteConCadenaAsync(
        string cadena,
        string sql,
        string referencia,
        CancellationToken ct)
    {
        try
        {
            await using var conexionSql = new SqlConnection(cadena);
            var mensajes = new List<string>();
            conexionSql.InfoMessage += (_, evento) =>
            {
                if (!string.IsNullOrWhiteSpace(evento.Message))
                {
                    lock (mensajes)
                    {
                        mensajes.Add(evento.Message.Trim());
                    }
                }
            };
            await conexionSql.OpenAsync(ct);
            await using var comando = new SqlCommand(sql, conexionSql)
            {
                CommandTimeout = TiempoLimiteLoteSegundos
            };

            var resultados = new List<SqlResultadoSetResponse>();
            var truncado = false;
            int? filasAfectadas;
            await using (var lector = await comando.ExecuteReaderAsync(ct))
            {
                while (true)
                {
                    if (lector.FieldCount > 0)
                    {
                        var conjunto = new SqlResultadoSetResponse();
                        for (var i = 0; i < lector.FieldCount; i++)
                        {
                            var baseNombre = lector.GetName(i);
                            if (string.IsNullOrWhiteSpace(baseNombre))
                            {
                                baseNombre = "(Sin nombre)";
                            }

                            var nombre = baseNombre;
                            var sufijo = 2;
                            while (conjunto.Columnas.Any(c => string.Equals(c, nombre, StringComparison.OrdinalIgnoreCase)))
                            {
                                nombre = $"{baseNombre} ({sufijo})";
                                sufijo += 1;
                            }

                            conjunto.Columnas.Add(nombre);
                        }

                        while (await lector.ReadAsync(ct))
                        {
                            if (conjunto.Filas.Count >= MaximoFilas)
                            {
                                conjunto.Truncado = true;
                                truncado = true;
                                break;
                            }

                            var fila = new Dictionary<string, object?>(StringComparer.Ordinal);
                            for (var i = 0; i < lector.FieldCount; i++)
                            {
                                fila[conjunto.Columnas[i]] = ConvertirValor(lector.IsDBNull(i) ? null : lector.GetValue(i));
                            }

                            conjunto.Filas.Add(fila);
                        }

                        conjunto.TotalFilas = conjunto.Filas.Count;
                        resultados.Add(conjunto);
                        if (truncado)
                        {
                            break;
                        }
                    }

                    if (!await lector.NextResultAsync(ct))
                    {
                        break;
                    }
                }

                filasAfectadas = lector.RecordsAffected >= 0 ? lector.RecordsAffected : null;
            }

            List<string> salidaMensajes;
            lock (mensajes)
            {
                salidaMensajes = [.. mensajes];
            }

            if (filasAfectadas is >= 0)
            {
                salidaMensajes.Add(filasAfectadas == 1 ? "1 fila afectada." : $"{filasAfectadas} filas afectadas.");
            }

            var totalFilas = resultados.Sum(r => r.Filas.Count);
            var mensaje = resultados.Count > 0
                ? totalFilas == 1
                    ? "Ejecutado correctamente. 1 fila en el resultado."
                    : $"Ejecutado correctamente. {totalFilas} filas en el resultado."
                : filasAfectadas is >= 0
                    ? $"Ejecutado correctamente. Filas afectadas reportadas: {filasAfectadas}."
                    : "Ejecutado correctamente.";
            if (truncado)
            {
                mensaje += " Resultado truncado al máximo de filas.";
            }

            return new ResultadoLoteSql(true, mensaje, filasAfectadas, resultados, salidaMensajes);
        }
        catch (Exception ex) when (ex is SqlException or InvalidOperationException)
        {
            _logger.LogWarning(ex, "Falló la ejecución SQL de {Referencia}.", referencia);

            return new ResultadoLoteSql(false, Recortar(ex.Message, 4000), null, new(), new());
        }
    }

    private async Task<ErrorOr<(string Usuario, string Contrasena)>> ObtenerCredencialesAsync(
        long idConexion,
        string tipoAcceso,
        CancellationToken ct)
    {
        var tipo = NormalizarTipo(tipoAcceso);
        if (tipo is null)
        {
            return CommonErrors.Validation("tipo", "El tipo de acceso debe ser 'lectura' o 'ejecucion'.");
        }

        var conexion = await _archivo.ObtenerAsync(idConexion, ct);
        var acceso = conexion?.Accesos.FirstOrDefault(a => a.Tipo == tipo);
        if (acceso is null)
        {
            return Error.Failure(
                "Sql.SinCredencial",
                $"La conexión no tiene credencial de {(tipo == SqlAcceso.TipoLectura ? "lectura" : "ejecución")}. Captúrala en Configuración → SQL → Conexiones con el botón «{(tipo == SqlAcceso.TipoLectura ? "Lectura" : "Ejecución")}» de la conexión.");
        }

        return (acceso.Usuario, acceso.Contrasena);
    }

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
            ApplicationName = "Lefarma SQL Bandeja"
        };

        return constructor.ConnectionString;
    }

    private static object? ConvertirValor(object? valor)
    {
        return valor switch
        {
            null => null,
            DateTime fecha => fecha.ToString("yyyy-MM-ddTHH:mm:ss.fff", CultureInfo.InvariantCulture),
            DateTimeOffset fecha => fecha.ToString("yyyy-MM-ddTHH:mm:ss.fffzzz", CultureInfo.InvariantCulture),
            byte[] bytes => $"(binario {bytes.Length} bytes)",
            Guid guid => guid.ToString(),
            TimeSpan tiempo => tiempo.ToString(),
            _ => valor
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

    private static string Recortar(string texto, int maximo)
        => texto.Length <= maximo ? texto : texto[..maximo];
}
