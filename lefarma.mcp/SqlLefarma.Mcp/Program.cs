using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using ModelContextProtocol.Protocol;
using SqlLefarma.Mcp;

if (args.Length > 0 && args[0].Equals("migrar", StringComparison.OrdinalIgnoreCase))
{
    return await Migracion.EjecutarAsync(args[1..]);
}

var builder = Host.CreateApplicationBuilder(args);
builder.Logging.ClearProviders();
builder.Logging.AddConsole(opciones => opciones.LogToStandardErrorThreshold = LogLevel.Trace);
builder.Logging.SetMinimumLevel(LogLevel.Warning);

builder.Services.AddSingleton<ApiLefarma>();
builder.Services
    .AddMcpServer(opciones =>
    {
        opciones.ServerInfo = new Implementation
        {
            Name = "sql-lefarma",
            Version = typeof(ApiLefarma).Assembly.GetName().Version?.ToString(3) ?? "1.0.0"
        };
        opciones.ServerInstructions = Instrucciones.Texto;
    })
    .WithStdioServerTransport()
    .WithToolsFromAssembly();

await builder.Build().RunAsync();
return 0;
