using System.Globalization;
using System.Text.Json;
using CsvHelper;
using CsvHelper.Configuration;
using ErrorOr;
using Lefarma.API.Domain.Entities.Catalogos;
using Lefarma.API.Domain.Entities.Rh;
using Lefarma.API.Domain.Interfaces.Admin;
using Lefarma.API.Features.Configuracion;
using Lefarma.API.Features.Rh.SolicitudesPersonal;
using Lefarma.API.Features.Rh.Vacaciones.DTOs;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Shared.Constants;
using Lefarma.API.Shared.Errors;
using Lefarma.API.Shared.Logging;
using Lefarma.API.Shared.Services;
using Microsoft.EntityFrameworkCore;

namespace Lefarma.API.Features.Rh.Vacaciones
{
    public class VacacionesService : BaseService, IVacacionesService
    {
        private readonly IAdminRepository _adminRepository;
        private readonly ApplicationDbContext _context;
        private readonly AsistenciasDbContext _asistenciasContext;
        private readonly AsokamDbContext _asokamContext;
        private readonly IConfiguracionRuntimeService _configuracion;

        public VacacionesService(
            IAdminRepository adminRepository,
            ApplicationDbContext context, 
            AsistenciasDbContext asistenciasContext, 
            AsokamDbContext asokamContext, 
            IConfiguracionRuntimeService configuracion,
            IWideEventAccessor wideEventAccessor)
            : base(wideEventAccessor)
        {
            _adminRepository = adminRepository;
            _context = context;
            _asistenciasContext = asistenciasContext;
            _asokamContext = asokamContext;
            _configuracion = configuracion;
        }

        protected override string EntityName => "DiasHabiles";

        private static readonly JsonSerializerOptions HistorialJsonOptions = new()
        {
            PropertyNamingPolicy = JsonNamingPolicy.CamelCase
        };

        private static List<SaldoVacacionesAjusteHistorialDto> DeserializarHistorialAjustes(string? json)
        {
            if (string.IsNullOrWhiteSpace(json))
                return new List<SaldoVacacionesAjusteHistorialDto>();

            try
            {
                return JsonSerializer.Deserialize<List<SaldoVacacionesAjusteHistorialDto>>(json, HistorialJsonOptions)
                    ?? new List<SaldoVacacionesAjusteHistorialDto>();
            }
            catch (JsonException)
            {
                return new List<SaldoVacacionesAjusteHistorialDto>();
            }
        }

        public async Task<ErrorOr<List<DiaHabilResponse>>> ObtenerDiasHabilesAsync(DiaHabilRequest request)
        {
            try
            {
                var query = from d in _context.DiasHabiles.AsNoTracking().Where(d => d.Activo)
                              join e in _context.Empresas.AsNoTracking() on d.IdEmpresa equals e.IdEmpresa
                              join s in _context.Sucursales.AsNoTracking() on d.IdSucursal equals s.IdSucursal into sg
                              from s in sg.DefaultIfEmpty()
                              select new DiaHabilResponse
                              {
                                  IdDiaHabil = d.IdDiaHabil,
                                  IdEmpresa = d.IdEmpresa,
                                  EmpresaNombre = e.Nombre,
                                  IdSucursal = d.IdSucursal,
                                  SucursalNombre = s != null ? s.Nombre : null,
                                  Anio = d.Anio,
                                  Mes = d.Mes,
                                  Dia = d.Dia,
                                  Fecha = d.Fecha,
                                  Descripcion = d.Descripcion,
                                  ConsumeSaldo = d.ConsumeSaldo,
                                  Activo = d.Activo
                              };

                if (request.IdEmpresa.HasValue)
                    query = query.Where(d => d.IdEmpresa == request.IdEmpresa.Value);

                if (request.IdSucursal.HasValue)
                    query = query.Where(d => d.IdSucursal == request.IdSucursal.Value);

                if (request.Anio.HasValue)
                    query = query.Where(d => d.Anio == request.Anio.Value);

                if (request.Mes.HasValue)
                    query = query.Where(d => d.Mes == request.Mes.Value);

                var result = await query
                    .OrderBy(d => d.Fecha)
                    .ToListAsync();

                return result;
            }
            catch (Exception ex)
            {
                EnrichWideEvent("ObtenerDiasHabiles", exception: ex);
                return CommonErrors.InternalServerError("Error al obtener días hábiles");
            }
        }

        public async Task<ErrorOr<CargaDiasHabilesResultResponse>> CargarDiasHabilesManualAsync(CargaDiasHabilesRequest request, int idUsuario)
        {
            try
            {
                var fechas = request.Fechas.Select(f => (
                    Fecha: new DateTime(f.Anio, f.Mes, f.Dia),
                    Descripcion: f.Descripcion ?? request.DescripcionGeneral,
                    ConsumeSaldo: f.ConsumeSaldo
                )).ToList();
                return await CargarDiasHabilesInternoAsync(request.IdEmpresa, request.IdSucursal, fechas, idUsuario);
            }
            catch (Exception ex)
            {
                EnrichWideEvent("CargarDiasHabilesManual", exception: ex);
                return CommonErrors.InternalServerError("Error al cargar días hábiles");
            }
        }

        public async Task<ErrorOr<CargaDiasHabilesResultResponse>> CargarDiasHabilesDesdeCsvAsync(IFormFile file, int idEmpresa, int? idSucursal, int idUsuario)
        {
            try
            {
                if (file == null || file.Length == 0)
                    return CommonErrors.Validation("file", "El archivo CSV es requerido");

                if (!file.FileName.EndsWith(".csv", StringComparison.OrdinalIgnoreCase))
                    return CommonErrors.Validation("file", "El archivo debe tener extensión .csv");

                var csvConfig = new CsvConfiguration(CultureInfo.InvariantCulture)
                {
                    HasHeaderRecord = true,
                    HeaderValidated = null,
                    MissingFieldFound = null,
                    TrimOptions = TrimOptions.Trim,
                    BadDataFound = null,
                };

                using var reader = new StreamReader(file.OpenReadStream());
                using var csv = new CsvReader(reader, csvConfig);

                var rows = csv.GetRecords<CargaDiasHabilesCsvRow>().ToList();
                var fechas = rows.Select(r => (
                    Fecha: new DateTime(r.Anio, r.Mes, r.Dia),
                    Descripcion: (string?)r.Descripcion,
                    ConsumeSaldo: r.ConsumeSaldo
                )).ToList();

                return await CargarDiasHabilesInternoAsync(idEmpresa, idSucursal, fechas, idUsuario);
            }
            catch (Exception ex)
            {
                EnrichWideEvent("CargarDiasHabilesCsv", exception: ex);
                return CommonErrors.InternalServerError("Error al procesar el archivo CSV");
            }
        }

        private async Task<ErrorOr<CargaDiasHabilesResultResponse>> CargarDiasHabilesInternoAsync(
            int idEmpresa, int? idSucursal, List<(DateTime Fecha, string? Descripcion, bool ConsumeSaldo)> fechas, int idUsuario)
        {
            var result = new CargaDiasHabilesResultResponse
            {
                TotalRows = fechas.Count,
                SuccessCount = 0,
                ErrorCount = 0,
                Errors = new List<BulkUploadRowError>()
            };

            var empresa = await _context.Empresas.AsNoTracking().FirstOrDefaultAsync(e => e.IdEmpresa == idEmpresa);
            if (empresa == null)
                return CommonErrors.NotFound("Empresa", idEmpresa.ToString());

            if (idSucursal.HasValue)
            {
                var sucursal = await _context.Sucursales.AsNoTracking().FirstOrDefaultAsync(s => s.IdSucursal == idSucursal.Value);
                if (sucursal == null)
                    return CommonErrors.NotFound("Sucursal", idSucursal.Value.ToString());
            }

            using var transaction = await _context.Database.BeginTransactionAsync();

            try
            {
                var diasHabiles = new List<DiaHabil>();
                var rowNumber = 1;

                foreach (var (fecha, descripcion, consumeSaldo) in fechas)
                {
                    var exists = await _context.DiasHabiles
                        .AsNoTracking()
                        .AnyAsync(d => d.IdEmpresa == idEmpresa
                            && d.Fecha == fecha
                            && d.Activo);

                    if (exists)
                    {
                        result.ErrorCount++;
                        result.Errors.Add(new BulkUploadRowError
                        {
                            RowNumber = rowNumber,
                            RowData = $"{fecha.Day}/{fecha.Month}/{fecha.Year}",
                            Error = "El día ya existe para esta empresa."
                        });
                        rowNumber++;
                        continue;
                    }

                    var diaHabil = new DiaHabil
                    {
                        IdEmpresa = idEmpresa,
                        IdSucursal = idSucursal,
                        Anio = fecha.Year,
                        Mes = fecha.Month,
                        Dia = fecha.Day,
                        Fecha = fecha,
                        Descripcion = descripcion,
                        ConsumeSaldo = consumeSaldo
                    };

                    diasHabiles.Add(diaHabil);
                    result.SuccessCount++;
                    rowNumber++;
                }

                await _context.DiasHabiles.AddRangeAsync(diasHabiles);
                await _context.SaveChangesAsync();

                var usuariosQuery = _context.UsuariosDetalle
                    .AsNoTracking()
                    .Where(u => u.IdEmpresa == idEmpresa && u.Activo);

                if (idSucursal.HasValue)
                    usuariosQuery = usuariosQuery.Where(u => u.IdSucursal == idSucursal.Value);

                var tipoFestivo = await _context.TiposDia
                    .AsNoTracking()
                    .FirstOrDefaultAsync(t => t.Activo && t.Clave == "FESTIVO");

                if (tipoFestivo == null)
                    return CommonErrors.NotFound("TipoDia", "FESTIVO");
                
                await _context.SaveChangesAsync();
                await transaction.CommitAsync();

                var usuariosAfectados = await _context.UsuariosDetalle
                    .AsNoTracking()
                    .Where(u => u.IdEmpresa == idEmpresa && u.Activo)
                    .Select(u => u.IdUsuario)
                    .Distinct()
                    .CountAsync();

                result.UsuariosAfectados = usuariosAfectados;
                result.VacacionesGeneradas = fechas.Count;

                EnrichWideEvent("CargarDiasNoHabiles", count: result.SuccessCount, additionalContext: new Dictionary<string, object>
                {
                    ["idEmpresa"] = idEmpresa,
                    ["idSucursal"] = idSucursal?.ToString() ?? "null",
                    ["usuariosAfectados"] = result.UsuariosAfectados,
                    ["vacacionesGeneradas"] = result.VacacionesGeneradas
                });

                return result;
            }
            catch (Exception)
            {
                await transaction.RollbackAsync();
                throw;
            }
        }

        public async Task<ErrorOr<Deleted>> EliminarDiaHabilAsync(int idDiaHabil, int idUsuario)
        {
            try
            {
                var dia = await _context.DiasHabiles.FirstOrDefaultAsync(d => d.IdDiaHabil == idDiaHabil && d.Activo);
                if (dia == null)
                    return CommonErrors.NotFound("DiaHabil", idDiaHabil.ToString());

                dia.Activo = false;

                await _context.SaveChangesAsync();
                return Result.Deleted;
            }
            catch (Exception ex)
            {
                EnrichWideEvent("EliminarDiaHabil", exception: ex);
                return CommonErrors.InternalServerError("Error al eliminar día hábil");
            }
        }
        public async Task<ErrorOr<List<SaldoVacacionesResponse>>> ObtenerSaldosAsync(SaldoVacacionesRequest request)
        {
            try
            {
                var hoy = DateTime.Today;
                var query = _context.SaldosVacacionesPeriodos
                    .AsNoTracking()
                    .Where(s => s.Activo)
                    .AsQueryable();

                if (request.IdEmpresa.HasValue)
                    query = query.Where(s => s.IdEmpresa == request.IdEmpresa.Value);

                if (request.IdUsuario.HasValue)
                    query = query.Where(s => s.IdUsuario == request.IdUsuario.Value);

                if (request.SoloVigentes)
                    query = query.Where(s => s.FechaInicioPeriodo <= hoy && s.FechaFinPeriodo >= hoy);

                if (request.FechaInicioPeriodo.HasValue)
                    query = query.Where(s => s.FechaFinPeriodo >= request.FechaInicioPeriodo.Value);

                if (request.FechaFinPeriodo.HasValue)
                    query = query.Where(s => s.FechaInicioPeriodo <= request.FechaFinPeriodo.Value);

                var saldos = await query
                    .OrderBy(s => s.FechaInicioPeriodo)
                    .ThenBy(s => s.IdUsuario)
                    .ToListAsync();

                var idsUsuarios = saldos.Select(s => s.IdUsuario).Distinct().ToList();

                var usuarios = await _asokamContext.Usuarios
                    .AsNoTracking()
                    .Where(u => idsUsuarios.Contains(u.IdUsuario))
                    .Select(u => new { u.IdUsuario, u.Correo, u.NombreCompleto })
                    .ToListAsync();

                var usuarioPorId = usuarios
                    .GroupBy(u => u.IdUsuario)
                    .ToDictionary(g => g.Key, g => g.First());

                var correos = usuarios
                    .Select(u => u.Correo)
                    .Where(c => !string.IsNullOrWhiteSpace(c))
                    .Distinct()
                    .ToList();

                var empleados = await _asistenciasContext.VwEmpleados
                    .AsNoTracking()
                    .Where(e => e.Correo != null && correos.Contains(e.Correo))
                    .Select(e => new { e.Correo, e.Nomina })
                    .ToListAsync();

                var nominaPorCorreo = empleados
                    .GroupBy(e => e.Correo, StringComparer.OrdinalIgnoreCase)
                    .ToDictionary(g => g.Key!, g => g.First().Nomina, StringComparer.OrdinalIgnoreCase);

                var result = saldos.Select(s =>
                {
                    usuarioPorId.TryGetValue(s.IdUsuario, out var usuario);
                    long? nomina = null;
                    if (usuario != null && !string.IsNullOrWhiteSpace(usuario.Correo))
                        nominaPorCorreo.TryGetValue(usuario.Correo, out nomina);

                    return new SaldoVacacionesResponse
                    {
                        IdSaldo = s.IdSaldo,
                        IdUsuario = s.IdUsuario,
                        UsuarioNombre = usuario?.NombreCompleto,
                        Nomina = nomina,
                        IdEmpresa = s.IdEmpresa,
                        FechaInicioPeriodo = s.FechaInicioPeriodo,
                        FechaFinPeriodo = s.FechaFinPeriodo,
                        FechaLimiteDisfrute = s.FechaLimiteDisfrute,
                        NumeroPeriodo = s.NumeroPeriodo,
                        Periodo = VacacionesPeriodoHelper.EtiquetaPeriodo(s.FechaInicioPeriodo, s.FechaFinPeriodo),
                        DiasGenerados = s.DiasGenerados,
                        DiasVencidos = s.DiasVencidos,
                        DiasCompensados = s.DiasCompensados,
                        DiasAjustados = s.DiasAjustados,
                        DiasAjustadosArrastre = s.DiasAjustadosArrastre,
                        DiasTomados = s.DiasTomados,
                        DiasPendientes = s.DiasPendientes,
                        DiasPendientesTotal = s.DiasPendientes,
                        Activo = s.Activo
                    };
                }).ToList();

                return result;
            }
            catch (Exception ex)
            {
                EnrichWideEvent("ObtenerSaldos", exception: ex);
                return CommonErrors.InternalServerError("Error al obtener saldos de vacaciones");
            }
        }

        public async Task<ErrorOr<SaldoVacacionesDetalleResponse>> ObtenerDetalleSaldoAsync(int idSaldo)
        {
            try
            {
                var saldo = await _context.SaldosVacacionesPeriodos
                    .AsNoTracking()
                    .FirstOrDefaultAsync(s => s.IdSaldo == idSaldo && s.Activo);

                if (saldo is null)
                    return CommonErrors.NotFound("SaldoVacacionesPeriodo", idSaldo.ToString());

                var usuario = await _asokamContext.Usuarios
                    .AsNoTracking()
                    .Where(u => u.IdUsuario == saldo.IdUsuario)
                    .Select(u => new { u.Correo, u.NombreCompleto })
                    .FirstOrDefaultAsync();

                var empleado = string.IsNullOrWhiteSpace(usuario?.Correo)
                    ? null
                    : await _asistenciasContext.VwEmpleados
                        .AsNoTracking()
                        .Where(e => e.Correo == usuario!.Correo)
                        .Select(e => new
                        {
                            e.Nomina,
                            e.Puesto,
                            e.Departamento,
                            e.Empresa,
                            e.Fechaingreso,
                            e.Antiguedad,
                            e.Vacacionesxantiguedad,
                            e.VacacionesxantiguedadASumar
                        })
                        .FirstOrDefaultAsync();

                string? ajustadoPor = null;
                if (saldo.IdUsuarioModificacion.HasValue)
                {
                    ajustadoPor = await _asokamContext.Usuarios
                        .AsNoTracking()
                        .Where(u => u.IdUsuario == saldo.IdUsuarioModificacion.Value)
                        .Select(u => u.NombreCompleto)
                        .FirstOrDefaultAsync();
                }

                var historialAjustes = DeserializarHistorialAjustes(saldo.HistorialAjustes);
                if (historialAjustes.Count > 0)
                {
                    var idsAjuste = historialAjustes.Select(h => h.IdUsuario).Distinct().ToList();
                    var nombresAjuste = await _asokamContext.Usuarios
                        .AsNoTracking()
                        .Where(u => idsAjuste.Contains(u.IdUsuario))
                        .Select(u => new { u.IdUsuario, u.NombreCompleto })
                        .ToListAsync();
                    var nombrePorId = nombresAjuste.ToDictionary(u => u.IdUsuario, u => u.NombreCompleto);
                    foreach (var entrada in historialAjustes)
                    {
                        if (nombrePorId.TryGetValue(entrada.IdUsuario, out var nombreAjuste))
                            entrada.UsuarioNombre = nombreAjuste;
                    }
                }

                var estados = await _context.WorkflowEstados
                    .AsNoTracking()
                    .Select(e => new { e.IdEstado, e.Codigo, e.Nombre })
                    .ToListAsync();

                var estadoPorId = estados.ToDictionary(e => e.IdEstado);

                var idsTipoVacaciones = await _context.TiposSolicitud
                    .AsNoTracking()
                    .Where(t => t.Clave == "vacaciones")
                    .Select(t => t.IdTipoSolicitud)
                    .ToListAsync();

                var solicitudes = await _context.SolicitudesPersonal
                    .AsNoTracking()
                    .Where(s => (s.IdUsuarioSolicitante ?? s.IdUsuarioCreador) == saldo.IdUsuario
                        && s.FechaInicio.HasValue && s.FechaFin.HasValue
                        && s.FechaInicio.Value <= saldo.FechaFinPeriodo
                        && s.FechaFin.Value >= saldo.FechaInicioPeriodo
                        && idsTipoVacaciones.Contains(s.IdTipoSolicitud))
                    .OrderByDescending(s => s.FechaInicio)
                    .Select(s => new { s.IdSolicitud, s.Folio, s.FechaInicio, s.FechaFin, s.IdEmpresa, s.IdEstado })
                    .ToListAsync();

                var idsSolicitudes = solicitudes.Select(s => s.IdSolicitud).ToList();
                var fechasDetallePorSolicitud = (await _context.SolicitudesPersonalDetalle
                        .AsNoTracking()
                        .Where(d => idsSolicitudes.Contains(d.IdSolicitud))
                        .Select(d => new { d.IdSolicitud, d.Fecha })
                        .ToListAsync())
                    .GroupBy(d => d.IdSolicitud)
                    .ToDictionary(g => g.Key, g => g.Select(d => d.Fecha).ToList());

                var solicitudesDetalle = new List<SolicitudVacacionesDetalleDto>();
                var diasEnTramite = 0;

                foreach (var solicitud in solicitudes)
                {
                    estadoPorId.TryGetValue(solicitud.IdEstado, out var estado);
                    var codigo = estado?.Codigo;
                    var esCerrada = codigo == WorkflowEstadoCodigo.CERRADA;

                    if (!esCerrada
                        && (codigo == WorkflowEstadoCodigo.CANCELADA || codigo == WorkflowEstadoCodigo.RECHAZADA))
                        continue;

                    var fechasDetalle = fechasDetallePorSolicitud.GetValueOrDefault(solicitud.IdSolicitud);
                    var fechas = fechasDetalle is { Count: > 0 }
                        ? await SolicitudPersonalService.ObtenerFechasQueConsumenSaldoAsync(
                            _context, solicitud.IdEmpresa, fechasDetalle)
                        : await SolicitudPersonalService.ObtenerFechasQueConsumenSaldoAsync(
                            _context, solicitud.IdEmpresa, solicitud.FechaInicio!.Value, solicitud.FechaFin!.Value);

                    var fechasPeriodo = fechas
                        .Where(f => f >= saldo.FechaInicioPeriodo && f <= saldo.FechaFinPeriodo)
                        .ToList();

                    if (fechasPeriodo.Count == 0)
                        continue;

                    if (!esCerrada)
                        diasEnTramite += fechasPeriodo.Count;

                    solicitudesDetalle.Add(new SolicitudVacacionesDetalleDto
                    {
                        IdSolicitud = solicitud.IdSolicitud,
                        Folio = solicitud.Folio,
                        EstadoCodigo = codigo,
                        EstadoNombre = estado?.Nombre,
                        EnTramite = !esCerrada,
                        FechaInicio = solicitud.FechaInicio!.Value,
                        FechaFin = solicitud.FechaFin!.Value,
                        Dias = fechasPeriodo.Count,
                        Fechas = fechasPeriodo
                    });
                }

                var historial = await _context.SaldosVacacionesPeriodos
                    .AsNoTracking()
                    .Where(s => s.IdUsuario == saldo.IdUsuario && s.Activo)
                    .OrderByDescending(s => s.FechaInicioPeriodo)
                    .Select(s => new SaldoVacacionesHistorialDto
                    {
                        IdSaldo = s.IdSaldo,
                        NumeroPeriodo = s.NumeroPeriodo,
                        FechaInicioPeriodo = s.FechaInicioPeriodo,
                        FechaFinPeriodo = s.FechaFinPeriodo,
                        Periodo = VacacionesPeriodoHelper.EtiquetaPeriodo(s.FechaInicioPeriodo, s.FechaFinPeriodo),
                        DiasGenerados = s.DiasGenerados,
                        DiasVencidos = s.DiasVencidos,
                        DiasCompensados = s.DiasCompensados,
                        DiasAjustados = s.DiasAjustados,
                        DiasAjustadosArrastre = s.DiasAjustadosArrastre,
                        DiasTomados = s.DiasTomados,
                        DiasPendientes = s.DiasPendientes
                    })
                    .ToListAsync();

                var arrastres = await _context.SaldosVacacionesArrastres
                    .AsNoTracking()
                    .Where(h => h.IdUsuario == saldo.IdUsuario && h.Activo)
                    .OrderBy(h => h.FechaCorte)
                    .ThenBy(h => h.IdArrastre)
                    .Select(h => new SaldoVacacionesArrastreDto
                    {
                        IdArrastre = h.IdArrastre,
                        Descripcion = h.Descripcion,
                        FechaCorte = h.FechaCorte,
                        DiasTotal = h.DiasTotal,
                        DiasAplicados = h.DiasAplicados,
                        DiasRestante = h.DiasRestante
                    })
                    .ToListAsync();

                return new SaldoVacacionesDetalleResponse
                {
                    IdSaldo = saldo.IdSaldo,
                    IdUsuario = saldo.IdUsuario,
                    UsuarioNombre = usuario?.NombreCompleto,
                    Correo = usuario?.Correo,
                    Nomina = empleado?.Nomina,
                    IdEmpresa = saldo.IdEmpresa,
                    FechaInicioPeriodo = saldo.FechaInicioPeriodo,
                    FechaFinPeriodo = saldo.FechaFinPeriodo,
                    FechaLimiteDisfrute = saldo.FechaLimiteDisfrute,
                    NumeroPeriodo = saldo.NumeroPeriodo,
                    Periodo = VacacionesPeriodoHelper.EtiquetaPeriodo(saldo.FechaInicioPeriodo, saldo.FechaFinPeriodo),
                    Puesto = empleado?.Puesto,
                    Departamento = empleado?.Departamento,
                    EmpleadoEmpresa = empleado?.Empresa,
                    FechaIngreso = empleado?.Fechaingreso,
                    Antiguedad = empleado?.Antiguedad,
                    VacacionesPorAntiguedad = empleado?.VacacionesxantiguedadASumar ?? empleado?.Vacacionesxantiguedad,
                    DiasGenerados = saldo.DiasGenerados,
                    DiasVencidos = saldo.DiasVencidos,
                    DiasCompensados = saldo.DiasCompensados,
                    DiasAjustados = saldo.DiasAjustados,
                    DiasAjustadosArrastre = saldo.DiasAjustadosArrastre,
                    DiasTomados = saldo.DiasTomados,
                    DiasPendientes = saldo.DiasPendientes,
                    DiasPendientesTotal = saldo.DiasPendientes,
                    FechaModificacion = saldo.FechaModificacion,
                    AjustadoPor = ajustadoPor,
                    DiasEnTramite = diasEnTramite,
                    DiasPendientesProyectado = saldo.DiasPendientes - diasEnTramite,
                    Solicitudes = solicitudesDetalle,
                    Historial = historial,
                    Arrastres = arrastres,
                    HistorialAjustes = historialAjustes
                };
            }
            catch (Exception ex)
            {
                EnrichWideEvent("ObtenerDetalleSaldo", entityId: idSaldo, exception: ex);
                return CommonErrors.InternalServerError("Error al obtener el detalle del saldo de vacaciones");
            }
        }

        public async Task<ErrorOr<SaldoVacacionesResponse>> AjustarSaldoAsync(int idSaldo, SaldoVacacionesAjusteRequest request, int idUsuario)
        {
            try
            {
                var saldo = await _context.SaldosVacacionesPeriodos
                    .FirstOrDefaultAsync(s => s.IdSaldo == idSaldo && s.Activo);

                if (saldo is null)
                    return CommonErrors.NotFound("SaldoVacacionesPeriodo", idSaldo.ToString());

                var motivo = request.Motivo?.Trim();
                if (string.IsNullOrWhiteSpace(motivo))
                    return CommonErrors.Validation("motivo", "El motivo del ajuste es obligatorio.");
                if (motivo.Length > 300)
                    return CommonErrors.Validation("motivo", "El motivo del ajuste no puede exceder 300 caracteres.");

                if (request.DiasAjustados is null && request.DiasVencidos is null && request.DiasCompensados is null)
                    return CommonErrors.Validation("ajuste", "Debe indicar al menos un valor a ajustar.");

                if (request.DiasVencidos.HasValue && request.DiasVencidos.Value < 0)
                    return CommonErrors.Validation("diasVencidos", "Los días vencidos no pueden ser negativos.");
                if (request.DiasCompensados.HasValue && request.DiasCompensados.Value < 0)
                    return CommonErrors.Validation("diasCompensados", "Los días compensados no pueden ser negativos.");

                if (new[] { request.DiasAjustados, request.DiasVencidos, request.DiasCompensados }
                    .Any(v => v.HasValue && v.Value != Math.Truncate(v.Value)))
                    return CommonErrors.Validation("ajuste", "Los días deben ser números enteros.");

                if (new[] { request.DiasAjustados, request.DiasVencidos, request.DiasCompensados }
                    .Any(v => v.HasValue && Math.Abs(v.Value) > 999m))
                    return CommonErrors.Validation("ajuste", "Los valores deben estar entre -999 y 999 días.");

                if (request.DiasAjustados.HasValue)
                    saldo.DiasAjustados = request.DiasAjustados.Value;
                if (request.DiasVencidos.HasValue)
                    saldo.DiasVencidos = request.DiasVencidos.Value;
                if (request.DiasCompensados.HasValue)
                    saldo.DiasCompensados = request.DiasCompensados.Value;

                saldo.IdUsuarioModificacion = idUsuario;
                saldo.FechaModificacion = DateTime.Now;

                var historial = DeserializarHistorialAjustes(saldo.HistorialAjustes);
                historial.Add(new SaldoVacacionesAjusteHistorialDto
                {
                    Fecha = saldo.FechaModificacion.Value,
                    IdUsuario = idUsuario,
                    Motivo = motivo!,
                    DiasAjustados = saldo.DiasAjustados,
                    DiasVencidos = saldo.DiasVencidos,
                    DiasCompensados = saldo.DiasCompensados
                });
                saldo.HistorialAjustes = JsonSerializer.Serialize(historial, HistorialJsonOptions);

                await _context.SaveChangesAsync();

                EnrichWideEvent("AjustarSaldo", entityId: idSaldo, additionalContext: new Dictionary<string, object>
                {
                    ["diasAjustados"] = saldo.DiasAjustados,
                    ["diasVencidos"] = saldo.DiasVencidos,
                    ["diasCompensados"] = saldo.DiasCompensados,
                    ["diasPendientes"] = saldo.DiasPendientes,
                    ["idUsuarioModificacion"] = idUsuario
                });

                return new SaldoVacacionesResponse
                {
                    IdSaldo = saldo.IdSaldo,
                    IdUsuario = saldo.IdUsuario,
                    IdEmpresa = saldo.IdEmpresa,
                    FechaInicioPeriodo = saldo.FechaInicioPeriodo,
                    FechaFinPeriodo = saldo.FechaFinPeriodo,
                    FechaLimiteDisfrute = saldo.FechaLimiteDisfrute,
                    NumeroPeriodo = saldo.NumeroPeriodo,
                    Periodo = VacacionesPeriodoHelper.EtiquetaPeriodo(saldo.FechaInicioPeriodo, saldo.FechaFinPeriodo),
                    DiasGenerados = saldo.DiasGenerados,
                    DiasVencidos = saldo.DiasVencidos,
                    DiasCompensados = saldo.DiasCompensados,
                    DiasAjustados = saldo.DiasAjustados,
                    DiasAjustadosArrastre = saldo.DiasAjustadosArrastre,
                    DiasTomados = saldo.DiasTomados,
                    DiasPendientes = saldo.DiasPendientes,
                    DiasPendientesTotal = saldo.DiasPendientes,
                    Activo = saldo.Activo
                };
            }
            catch (Exception ex)
            {
                EnrichWideEvent("AjustarSaldo", entityId: idSaldo, exception: ex);
                return CommonErrors.InternalServerError("Error al ajustar el saldo de vacaciones");
            }
        }

        public async Task<ErrorOr<SaldoVacacionesResponse>> CargarSaldoAsync(SaldoVacacionesCreateRequest request, int idUsuario)
        {
            try
            {
                var usuario = await _adminRepository.GetUsuarioDetalleAsync(request.IdUsuario);
                if (usuario == null)
                    return CommonErrors.NotFound("Usuario", request.IdUsuario.ToString());

                var empresa = await _context.Empresas.AsNoTracking().FirstOrDefaultAsync(e => e.IdEmpresa == request.IdEmpresa);
                if (empresa == null)
                    return CommonErrors.NotFound("Empresa", request.IdEmpresa.ToString());

                var correo = await _asokamContext.Usuarios
                    .AsNoTracking()
                    .Where(u => u.IdUsuario == request.IdUsuario)
                    .Select(u => u.Correo)
                    .FirstOrDefaultAsync();

                if (string.IsNullOrWhiteSpace(correo))
                    return CommonErrors.NotFound("CorreoUsuario", request.IdUsuario.ToString());

                var empleado = await _asistenciasContext.VwEmpleados
                    .AsNoTracking()
                    .Where(e => e.Correo == correo)
                    .Select(e => new { e.Fechaingreso })
                    .FirstOrDefaultAsync();

                if (empleado?.Fechaingreso is null)
                    return CommonErrors.NotFound("EmpleadoAsistencias", correo);

                var fechaReferencia = request.FechaInicioPeriodo ?? DateTime.Today;
                var mesesLimiteDisfrute = await VacacionesPeriodoHelper.ObtenerMesesLimiteDisfruteAsync(_configuracion);
                var (inicio, fin, limite, numero) = VacacionesPeriodoHelper.CalcularPeriodo(empleado.Fechaingreso.Value, fechaReferencia, mesesLimiteDisfrute);

                var existing = await _context.SaldosVacacionesPeriodos
                    .FirstOrDefaultAsync(s => s.IdUsuario == request.IdUsuario && s.FechaInicioPeriodo == inicio && s.Activo);

                if (existing != null)
                    return CommonErrors.AlreadyExists("SaldoVacacionesPeriodo", "usuario/período", $"{request.IdUsuario}/{inicio:yyyy-MM-dd}");

                var saldo = new SaldoVacacionesPeriodo
                {
                    IdUsuario = request.IdUsuario,
                    IdEmpresa = request.IdEmpresa,
                    FechaInicioPeriodo = inicio,
                    FechaFinPeriodo = fin,
                    FechaLimiteDisfrute = limite,
                    NumeroPeriodo = numero,
                    DiasGenerados = request.DiasGenerados ?? VacacionesPeriodoHelper.CalcularDiasGenerados(numero),
                    DiasVencidos = request.DiasVencidos,
                    DiasCompensados = request.DiasCompensados,
                    DiasAjustados = request.DiasAjustados,
                    DiasTomados = request.DiasTomados
                };

                _context.SaldosVacacionesPeriodos.Add(saldo);
                await _context.SaveChangesAsync();

                return new SaldoVacacionesResponse
                {
                    IdSaldo = saldo.IdSaldo,
                    IdUsuario = saldo.IdUsuario,
                    IdEmpresa = saldo.IdEmpresa,
                    FechaInicioPeriodo = saldo.FechaInicioPeriodo,
                    FechaFinPeriodo = saldo.FechaFinPeriodo,
                    FechaLimiteDisfrute = saldo.FechaLimiteDisfrute,
                    NumeroPeriodo = saldo.NumeroPeriodo,
                    Periodo = VacacionesPeriodoHelper.EtiquetaPeriodo(saldo.FechaInicioPeriodo, saldo.FechaFinPeriodo),
                    DiasGenerados = saldo.DiasGenerados,
                    DiasVencidos = saldo.DiasVencidos,
                    DiasCompensados = saldo.DiasCompensados,
                    DiasAjustados = saldo.DiasAjustados,
                    DiasAjustadosArrastre = saldo.DiasAjustadosArrastre,
                    DiasTomados = saldo.DiasTomados,
                    DiasPendientes = saldo.DiasPendientes,
                    DiasPendientesTotal = saldo.DiasPendientes,
                    Activo = saldo.Activo
                };
            }
            catch (Exception ex)
            {
                EnrichWideEvent("CargarSaldo", exception: ex);
                return CommonErrors.InternalServerError("Error al cargar saldo de vacaciones");
            }
        }
        public async Task<ErrorOr<List<UsuarioAfectadoResponse>>> ObtenerUsuariosAfectadosAsync(int idDiaHabil)
        {
            var dia = await _context.DiasHabiles
                .AsNoTracking()
                .FirstOrDefaultAsync(d => d.IdDiaHabil == idDiaHabil && d.Activo);

            if (dia == null)
                return CommonErrors.NotFound("DiaHabil", idDiaHabil.ToString());

            var query = from u in _context.UsuariosDetalle
                        join e in _context.Empresas on u.IdEmpresa equals e.IdEmpresa
                        join s in _context.Sucursales on u.IdSucursal equals s.IdSucursal into sg
                        from s in sg.DefaultIfEmpty()
                        where u.IdEmpresa == dia.IdEmpresa && u.Activo
                        select new { u, e, s };

            var usuarios = await query.ToListAsync();

            var idsUsuarios = usuarios.Select(x => x.u.IdUsuario).Distinct().ToList();
            var nombres = await _asokamContext.Usuarios
                .AsNoTracking()
                .Where(u => idsUsuarios.Contains(u.IdUsuario))
                .ToDictionaryAsync(u => u.IdUsuario, u => u.NombreCompleto ?? u.SamAccountName);

            var result = usuarios.Select(x => new UsuarioAfectadoResponse
            {
                IdUsuario = x.u.IdUsuario,
                NombreCompleto = nombres.GetValueOrDefault(x.u.IdUsuario),
                NumeroEmpleado = x.u.NumeroEmpleado,
                Puesto = x.u.Puesto,
                IdEmpresa = x.u.IdEmpresa,
                EmpresaNombre = x.e.Nombre,
                IdSucursal = x.u.IdSucursal,
                SucursalNombre = x.s?.Nombre,
                Activo = x.u.Activo
            }).ToList();

            return result;
        }
    }
}
