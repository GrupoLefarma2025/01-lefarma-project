using System.Data.Common;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Serilog;

namespace Lefarma.API.Infrastructure.Data;

public sealed class ConsultasLentasInterceptor : DbCommandInterceptor
{
    private static readonly TimeSpan Umbral = TimeSpan.FromMilliseconds(500);
    private const int LargoMaximoSql = 2000;

    public override DbDataReader ReaderExecuted(DbCommand command, CommandExecutedEventData eventData, DbDataReader result)
    {
        RegistrarSiEsLenta(command, eventData);
        return result;
    }

    public override ValueTask<DbDataReader> ReaderExecutedAsync(
        DbCommand command,
        CommandExecutedEventData eventData,
        DbDataReader result,
        CancellationToken cancellationToken = default)
    {
        RegistrarSiEsLenta(command, eventData);
        return ValueTask.FromResult(result);
    }

    public override object? ScalarExecuted(DbCommand command, CommandExecutedEventData eventData, object? result)
    {
        RegistrarSiEsLenta(command, eventData);
        return result;
    }

    public override ValueTask<object?> ScalarExecutedAsync(
        DbCommand command,
        CommandExecutedEventData eventData,
        object? result,
        CancellationToken cancellationToken = default)
    {
        RegistrarSiEsLenta(command, eventData);
        return ValueTask.FromResult(result);
    }

    public override int NonQueryExecuted(DbCommand command, CommandExecutedEventData eventData, int result)
    {
        RegistrarSiEsLenta(command, eventData);
        return result;
    }

    public override ValueTask<int> NonQueryExecutedAsync(
        DbCommand command,
        CommandExecutedEventData eventData,
        int result,
        CancellationToken cancellationToken = default)
    {
        RegistrarSiEsLenta(command, eventData);
        return ValueTask.FromResult(result);
    }

    private static void RegistrarSiEsLenta(DbCommand command, CommandExecutedEventData eventData)
    {
        if (eventData.Duration < Umbral)
        {
            return;
        }

        var sql = command.CommandText ?? string.Empty;
        if (sql.Length > LargoMaximoSql)
        {
            sql = sql[..LargoMaximoSql];
        }

        Log.ForContext<ConsultasLentasInterceptor>().Warning(
            "Consulta SQL lenta: {DuracionMs} ms. {Sql}",
            (long)eventData.Duration.TotalMilliseconds,
            sql);
    }
}
