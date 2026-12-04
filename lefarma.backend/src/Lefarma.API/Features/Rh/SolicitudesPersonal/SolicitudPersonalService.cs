using ErrorOr;
using Lefarma.API.Domain.Entities.Catalogos;
using Lefarma.API.Domain.Entities.Config;
using Lefarma.API.Domain.Entities.Rh;
using Lefarma.API.Domain.Interfaces.Admin;
using Lefarma.API.Domain.Interfaces.Config;
using Lefarma.API.Domain.Interfaces.Rh;
using Lefarma.API.Domain.ValueObjects.Config;
using Lefarma.API.Features.Config.Workflows.DTOs;
using Lefarma.API.Features.Config.Workflows.Handlers;
using Lefarma.API.Features.Configuracion;
using Lefarma.API.Features.Profile;
using Lefarma.API.Features.Rh.IncidenciasChecado;
using Lefarma.API.Features.Rh.IncidenciasChecado.DTOs;
using Lefarma.API.Features.Rh.SolicitudesPersonal.DTOs;
using Lefarma.API.Features.Rh.SolicitudesPersonal.Settings;
using Lefarma.API.Features.Rh.Vacaciones;
using Lefarma.API.Features.Rh.Vacaciones.DTOs;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Shared.Constants;
using Lefarma.API.Shared.Errors;
using Lefarma.API.Shared.Extensions;
using Lefarma.API.Shared.Helpers;
using Lefarma.API.Shared.Logging;
using Lefarma.API.Shared.Models;
using Lefarma.API.Shared.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using System.Collections.Generic;

namespace Lefarma.API.Features.Rh.SolicitudesPersonal
{
    public class SolicitudPersonalService : BaseService, ISolicitudPersonalService
    {
        private readonly IAdminRepository _adminRepository;
        private readonly ISolicitudPersonalRepository _repository;
        private readonly ITipoSolicitudRepository _tipoRepository;
        private readonly IWorkflowResolver _workflowResolver;
        private readonly ApplicationDbContext _context;
        private readonly AsokamDbContext _asokamContext;
        private readonly IJefeInmediatoResolver _jefeInmediatoResolver;
        private readonly ISolicitudPersonalFirmasService _firmasService;
        private readonly IEmpleadoRepository _empleadoRepository;
        private readonly IIncidenciasChecadoRepository _incidenciasRepository;
        private readonly IIncidenciasChecadoService _incidenciasChecadoService;
        private readonly IProfileService _profileService;
        private readonly HandlerConditionEvaluator _handlerConditionEvaluator;
        private readonly IConfiguracionRuntimeService _configuracion;
        private readonly int _limiteDescuentosJustificadosMes;
        private static readonly string[] EstadosTerminados = ["CERRADA", "CANCELADA", "RECHAZADA"];
        protected override string EntityName => "SolicitudPersonal";

        private sealed record ConsultaPreparada(
            IQueryable<SolicitudPersonal> Consulta,
            List<int> PasosParticipante,
            HashSet<int> PasosConJefeInmediato,
            HashSet<int> UsuariosDelJefe,
            DateTime? PeriodoDesde,
            DateTime? PeriodoHasta);

        public SolicitudPersonalService(
            IAdminRepository adminRepository,
            ISolicitudPersonalRepository repository,
            ITipoSolicitudRepository tipoRepository,
            IWorkflowResolver workflowResolver,
            ApplicationDbContext context,
            AsokamDbContext asokamContext,
            IJefeInmediatoResolver jefeInmediatoResolver,
            ISolicitudPersonalFirmasService firmasService,
            IEmpleadoRepository empleadoRepository,
            IIncidenciasChecadoRepository incidenciasRepository,
            IIncidenciasChecadoService incidenciasChecadoService,
            IProfileService profileService,
            HandlerConditionEvaluator handlerConditionEvaluator,
            IConfiguracionRuntimeService configuracion,
            IOptions<SolicitudesPersonalSettings> solicitudesSettings,
            IWideEventAccessor wideEventAccessor)
            : base(wideEventAccessor)
        {
            _repository = repository;
            _tipoRepository = tipoRepository;
            _workflowResolver = workflowResolver;
            _context = context;
            _asokamContext = asokamContext;
            _jefeInmediatoResolver = jefeInmediatoResolver;
            _firmasService = firmasService;
            _empleadoRepository = empleadoRepository;
            _incidenciasRepository = incidenciasRepository;
            _incidenciasChecadoService = incidenciasChecadoService;
            _profileService = profileService;
            _handlerConditionEvaluator = handlerConditionEvaluator;
            _configuracion = configuracion;
            _adminRepository = adminRepository;
            _limiteDescuentosJustificadosMes = Math.Max(1, solicitudesSettings.Value.LimiteDescuentosJustificadosMes);
        }

        private async Task<Dictionary<int, RhMappings.EmpleadoAsistenciasInfo>> ObtenerEmpleadosAsistenciasAsync(
            IEnumerable<int> idsUsuarios)
        {
            try
            {
                var empleados = await _empleadoRepository.ObtenerEmpleadosPorUsuariosAsync(idsUsuarios);

                return empleados.ToDictionary(
                    kvp => kvp.Key,
                    kvp => new RhMappings.EmpleadoAsistenciasInfo(
                        kvp.Value.EmpresaReal,
                        kvp.Value.Departamento,
                        kvp.Value.Puesto,
                        kvp.Value.Ubicacion));
            }
            catch (Exception ex)
            {
                EnrichWideEvent("EmpleadosAsistencias", exception: ex);
                return new Dictionary<int, RhMappings.EmpleadoAsistenciasInfo>();
            }
        }

        public async Task<ErrorOr<PagedResult<SolicitudPersonalResponse>>> GetAllAsync(
            SolicitudPersonalRequest request, int idUsuario, IEnumerable<int> rolesUsuario, bool puedeVerTodas)
        {
            try
            {
                var preparada = await PrepararConsultaAsync(request, idUsuario, rolesUsuario, puedeVerTodas);
                var esListaPendientes = request.SoloPendientes && !(puedeVerTodas && request.VerTodas);
                var consulta = AplicarGrupoEstados(preparada, esListaPendientes, idUsuario);
                var (items, totalCount) = await ObtenerPaginaAsync(consulta, request);

                EnrichWideEvent("GetAll", count: items.Count);
                return new PagedResult<SolicitudPersonalResponse>
                {
                    Items = items,
                    TotalCount = totalCount,
                    Page = Math.Max(1, request.Page),
                    PageSize = Math.Clamp(request.PageSize, 1, 100),
                };
            }
            catch (Exception ex)
            {
                EnrichWideEvent("GetAll", exception: ex);
                return CommonErrors.DatabaseError("obtener las solicitudes de personal");
            }
        }

        public async Task<ErrorOr<SolicitudPersonalBandejaResponse>> GetBandejaAsync(
            SolicitudPersonalRequest request, int idUsuario, IEnumerable<int> rolesUsuario, bool puedeVerTodas)
        {
            try
            {
                var preparada = await PrepararConsultaAsync(
                    request, idUsuario, rolesUsuario, puedeVerTodas);
                var esListaPendientes = request.SoloPendientes && !(puedeVerTodas && request.VerTodas);
                var consulta = AplicarGrupoEstados(preparada, esListaPendientes, idUsuario);
                var (items, totalCount) = await ObtenerPaginaAsync(consulta, request);
                var resumen = await CalcularResumenAsync(
                    request, consulta, preparada.PasosParticipante, totalCount);
                var page = Math.Max(1, request.Page);
                var pageSize = Math.Clamp(request.PageSize, 1, 100);

                EnrichWideEvent("GetBandeja", additionalContext: new Dictionary<string, object>
                {
                    ["page"] = page,
                    ["pageSize"] = pageSize,
                    ["totalCount"] = totalCount
                });

                return new SolicitudPersonalBandejaResponse
                {
                    Items = items,
                    TotalCount = totalCount,
                    Page = page,
                    PageSize = pageSize,
                    Resumen = resumen,
                };
            }
            catch (Exception ex)
            {
                EnrichWideEvent("GetBandeja", exception: ex);
                return CommonErrors.DatabaseError("obtener la bandeja de solicitudes de personal");
            }
        }

        public async Task<ErrorOr<SolicitudesPersonalConteosResponse>> GetConteosAsync(
            int idUsuario, IEnumerable<int> rolesUsuario, bool puedeVerTodas)
        {
            try
            {
                var request = new SolicitudPersonalRequest
                {
                    VerTodas = false,
                };
                var preparada = await PrepararConsultaAsync(
                    request, idUsuario, rolesUsuario, puedeVerTodas);

                var pendientes = await AplicarGrupoEstados(preparada, true, idUsuario).CountAsync();
                var terminadas = await AplicarGrupoTerminadas(
                    AplicarGrupoEstados(preparada, false, idUsuario)).CountAsync();

                EnrichWideEvent("GetConteos", additionalContext: new Dictionary<string, object>
                {
                    ["pendientes"] = pendientes,
                    ["terminadas"] = terminadas
                });

                return new SolicitudesPersonalConteosResponse
                {
                    Pendientes = pendientes,
                    Terminadas = terminadas,
                };
            }
            catch (Exception ex)
            {
                EnrichWideEvent("GetConteos", exception: ex);
                return CommonErrors.DatabaseError("contar las solicitudes de personal");
            }
        }

        private async Task<ConsultaPreparada> PrepararConsultaAsync(
            SolicitudPersonalRequest request, int idUsuario, IEnumerable<int> rolesUsuario, bool puedeVerTodas)
        {
            var q = _repository.GetQueryable().AsQueryable();
            var pasosParticipante = new List<int>();
            var pasosConJefeInmediatoIds = new HashSet<int>();
            var usuariosDelJefe = new HashSet<int>();

            if (request.IdEmpresa.HasValue)
                q = q.Where(x => x.IdEmpresa == request.IdEmpresa.Value);
            if (request.IdSucursal.HasValue)
                q = q.Where(x => x.IdSucursal == request.IdSucursal.Value);
            if (request.IdArea.HasValue)
                q = q.Where(x => x.IdArea == request.IdArea.Value);
            if (request.IdEstado.HasValue)
                q = q.Where(x => x.IdEstado == request.IdEstado.Value);
            if (request.IdUsuarioCreador.HasValue)
                q = q.Where(x => x.IdUsuarioCreador == request.IdUsuarioCreador.Value);
            if (request.IdUsuarioSolicitante.HasValue)
                q = q.Where(x => x.IdUsuarioSolicitante == request.IdUsuarioSolicitante.Value);
            if (request.IdTipoSolicitud.HasValue)
                q = q.Where(x => x.IdTipoSolicitud == request.IdTipoSolicitud.Value);

            if (!string.IsNullOrWhiteSpace(request.Categoria) && int.TryParse(request.Categoria, out var categoriaInt))
                q = q.Where(x => x.TipoSolicitud != null && (int)x.TipoSolicitud.Categoria == categoriaInt);

            if (!string.IsNullOrWhiteSpace(request.Estados))
            {
                var estados = request.Estados
                    .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                    .Select(e => e.ToUpperInvariant())
                    .Where(e => !string.IsNullOrWhiteSpace(e))
                    .ToList();
                q = q.Where(x => x.Estado != null && x.Estado.Codigo != null && estados.Contains(x.Estado.Codigo!.ToUpper()));
            }

            if (!string.IsNullOrWhiteSpace(request.IdsEstados))
            {
                var idsEstados = request.IdsEstados
                    .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                    .Select(v => int.TryParse(v, out var id) ? id : (int?)null)
                    .Where(id => id.HasValue)
                    .Select(id => id!.Value)
                    .ToList();
                if (idsEstados.Count > 0)
                    q = q.Where(x => idsEstados.Contains(x.IdEstado));
            }

            if (request.FechaCreacionDesde.HasValue)
            {
                var desde = request.FechaCreacionDesde.Value.Date;
                q = q.Where(x => x.FechaCreacion.Date >= desde);
            }
            if (request.FechaCreacionHasta.HasValue)
            {
                var hasta = request.FechaCreacionHasta.Value.Date;
                q = q.Where(x => x.FechaCreacion.Date <= hasta);
            }

            if (request.FechaDiasDesde.HasValue || request.FechaDiasHasta.HasValue)
            {
                var desde = request.FechaDiasDesde?.Date;
                var hasta = request.FechaDiasHasta?.Date;

                if (desde.HasValue && hasta.HasValue)
                {
                    var d = desde.Value;
                    var h = hasta.Value;
                    q = q.Where(x =>
                        x.FechaInicio.HasValue && x.FechaInicio.Value.Date <= h &&
                        (x.FechaFin.HasValue ? x.FechaFin.Value.Date >= d : x.FechaInicio.Value.Date >= d));
                }
                else if (desde.HasValue)
                {
                    var d = desde.Value;
                    q = q.Where(x =>
                        (x.FechaInicio.HasValue && x.FechaInicio.Value.Date >= d) ||
                        (x.FechaFin.HasValue && x.FechaFin.Value.Date >= d));
                }
                else if (hasta.HasValue)
                {
                    var h = hasta.Value;
                    q = q.Where(x =>
                        (x.FechaInicio.HasValue && x.FechaInicio.Value.Date <= h) ||
                        (x.FechaFin.HasValue && x.FechaFin.Value.Date <= h));
                }
            }

            if (!string.IsNullOrWhiteSpace(request.Busqueda))
            {
                var term = request.Busqueda.Trim();
                if (term.Length >= 2)
                {
                    var idsUsuarios = await _asokamContext.Usuarios
                        .AsNoTracking()
                        .Where(u =>
                            (u.NombreCompleto != null && u.NombreCompleto.Contains(term)) ||
                            (u.SamAccountName != null && u.SamAccountName.Contains(term)))
                        .Select(u => u.IdUsuario)
                        .ToListAsync();

                    q = q.Where(x =>
                        (x.Folio != null && x.Folio.Contains(term)) ||
                        idsUsuarios.Contains(x.IdUsuarioSolicitante ?? x.IdUsuarioCreador) ||
                        idsUsuarios.Contains(x.IdUsuarioCreador));
                }
                else
                {
                    q = q.Where(x => x.Folio != null && x.Folio.Contains(term));
                }
            }

            DateTime? periodoDesde = null;
            DateTime? periodoHasta = null;
            if (!string.IsNullOrWhiteSpace(request.Periodo) &&
                !string.Equals(request.Periodo, "personalizado", StringComparison.OrdinalIgnoreCase))
            {
                var (inicio, fin) = CalcularRangoPeriodo(request.Periodo);
                periodoDesde = inicio.Date;
                periodoHasta = fin.Date;
            }
            else if (request.FechaInicio.HasValue || request.FechaFin.HasValue)
            {
                periodoDesde = request.FechaInicio?.Date;
                periodoHasta = request.FechaFin?.Date;
            }

            HashSet<int>? idsUsuarioEmpleado = null;
            HashSet<int>? idsUsuarioNomina = null;

            if (!string.IsNullOrWhiteSpace(request.Nombre) ||
                !string.IsNullOrWhiteSpace(request.Departamento) ||
                !string.IsNullOrWhiteSpace(request.Puesto))
            {
                var ids = await _empleadoRepository.ResolverIdsUsuarioPorFiltroEmpleadoAsync(
                    request.Nombre, null, request.Departamento, request.Puesto);
                idsUsuarioEmpleado = ids.Count > 0 ? new HashSet<int>(ids) : new HashSet<int>();
            }

            if (request.Nomina.HasValue)
            {
                var idUsuarioPorNomina = await _empleadoRepository.ResolverIdUsuarioPorNominaAsync(request.Nomina.Value);
                idsUsuarioNomina = idUsuarioPorNomina.HasValue
                    ? new HashSet<int> { idUsuarioPorNomina.Value }
                    : new HashSet<int>();
            }

            if (idsUsuarioEmpleado != null || idsUsuarioNomina != null)
            {
                var sets = new List<HashSet<int>>();
                if (idsUsuarioEmpleado != null) sets.Add(idsUsuarioEmpleado);
                if (idsUsuarioNomina != null) sets.Add(idsUsuarioNomina);

                if (sets.Any(s => s.Count == 0))
                {
                    q = q.Where(x => false);
                }
                else
                {
                    var ids = new HashSet<int>(sets[0]);
                    for (var i = 1; i < sets.Count; i++)
                        ids.IntersectWith(sets[i]);

                    if (ids.Count > 0)
                        q = q.Where(x => ids.Contains(x.IdUsuarioSolicitante ?? x.IdUsuarioCreador));
                    else
                        q = q.Where(x => false);
                }
            }

            if (!puedeVerTodas || (puedeVerTodas && !request.VerTodas))
            {
                var rolesLista = rolesUsuario.ToList();

                pasosParticipante = await _context.WorkflowParticipantes
                    .Where(p => p.Activo && (
                        p.IdUsuario == idUsuario ||
                        (p.IdRol != null && rolesLista.Contains(p.IdRol.Value))
                    ))
                    .Select(p => p.IdPaso)
                    .Distinct()
                    .ToListAsync();

                var pasosConJefeInmediato = await _context.WorkflowParticipantes
                    .Where(p => p.Activo && p.RequiereJefeInmediato)
                    .GroupBy(p => p.IdPaso)
                    .Select(g => new { IdPaso = g.Key, Nivel = g.Min(p => p.NivelJefe ?? 1) })
                    .ToListAsync();

                var nivelPorPaso = pasosConJefeInmediato.ToDictionary(x => x.IdPaso, x => x.Nivel);
                pasosConJefeInmediatoIds = nivelPorPaso.Keys.ToHashSet();

                if (nivelPorPaso.Count > 0)
                {
                    var solicitantesEnPasosJefe = await _context.SolicitudesPersonal
                        .Where(s => pasosConJefeInmediatoIds.Contains(s.IdPasoActual ?? 0))
                        .Select(s => new
                        {
                            IdUsuarioJefe = s.IdUsuarioSolicitante ?? s.IdUsuarioCreador,
                            s.IdPasoActual,
                            s.IdWorkflow
                        })
                        .Distinct()
                        .ToListAsync();

                    var clavesJefe = new List<(int IdWorkflow, int IdUsuario, int Nivel)>();

                    foreach (var s in solicitantesEnPasosJefe)
                    {
                        if (!s.IdPasoActual.HasValue)
                            continue;
                        if (!nivelPorPaso.TryGetValue(s.IdPasoActual.Value, out var nivel))
                            continue;

                        clavesJefe.Add((s.IdWorkflow, s.IdUsuarioJefe, nivel));
                    }

                    var clavesDistintas = clavesJefe.Distinct().ToList();
                    var jefesPorClave = await _jefeInmediatoResolver
                        .ResolverJefesEfectivosAsync(clavesDistintas);

                    foreach (var clave in clavesDistintas)                    {
                        if (jefesPorClave.TryGetValue(clave, out var jefe)
                            && jefe.IdUsuario.HasValue
                            && jefe.IdUsuario.Value == idUsuario)
                        {
                            usuariosDelJefe.Add(clave.IdUsuario);
                        }
                    }
                }

                q = q.Where(x =>
                    x.IdUsuarioCreador == idUsuario ||
                    (x.IdUsuarioSolicitante ?? x.IdUsuarioCreador) == idUsuario ||
                    (
                        x.IdPasoActual != null &&
                        pasosConJefeInmediatoIds.Contains(x.IdPasoActual.Value) &&
                        usuariosDelJefe.Contains(x.IdUsuarioSolicitante ?? x.IdUsuarioCreador)
                    ) ||
                    (
                        pasosParticipante.Contains(x.IdPasoActual ?? 0) &&
                        x.IdEstado != 1
                    )
                );

            }

            return new ConsultaPreparada(
                q,
                pasosParticipante,
                pasosConJefeInmediatoIds,
                usuariosDelJefe,
                periodoDesde,
                periodoHasta);
        }

        private static IQueryable<SolicitudPersonal> AplicarGrupoEstados(
            ConsultaPreparada preparada, bool esListaPendientes, int idUsuario)
        {
            var q = preparada.Consulta;

            if (esListaPendientes)
            {
                var inicioMesAnterior = new DateTime(DateTime.Today.Year, DateTime.Today.Month, 1).AddMonths(-1);
                var desdeRango = preparada.PeriodoDesde ?? new DateTime(1900, 1, 1);
                var hastaRango = preparada.PeriodoHasta ?? new DateTime(9999, 12, 31);

                return q.Where(x =>
                    x.Estado != null && x.Estado.Codigo != null &&
                    !EstadosTerminados.Contains(x.Estado.Codigo!.ToUpper()) &&
                    (
                        ((x.FechaModificacion ?? x.FechaCreacion).Date >= desdeRango &&
                         (x.FechaModificacion ?? x.FechaCreacion).Date <= hastaRango) ||
                        (
                            (x.IdUsuarioCreador == idUsuario ||
                             (x.IdUsuarioSolicitante ?? x.IdUsuarioCreador) == idUsuario) &&
                            (x.FechaModificacion ?? x.FechaCreacion).Date >= inicioMesAnterior
                        ) ||
                        (
                            x.IdPasoActual != null &&
                            preparada.PasosConJefeInmediato.Contains(x.IdPasoActual.Value) &&
                            preparada.UsuariosDelJefe.Contains(x.IdUsuarioSolicitante ?? x.IdUsuarioCreador)
                        ) ||
                        (
                            preparada.PasosParticipante.Contains(x.IdPasoActual ?? 0) &&
                            x.IdEstado != 1
                        )
                    )
                );
            }

            if (preparada.PeriodoDesde.HasValue)
            {
                var desde = preparada.PeriodoDesde.Value;
                q = q.Where(x => (x.FechaModificacion ?? x.FechaCreacion).Date >= desde);
            }
            if (preparada.PeriodoHasta.HasValue)
            {
                var hasta = preparada.PeriodoHasta.Value;
                q = q.Where(x => (x.FechaModificacion ?? x.FechaCreacion).Date <= hasta);
            }

            return q;
        }

        private static IQueryable<SolicitudPersonal> AplicarGrupoTerminadas(
            IQueryable<SolicitudPersonal> q)
        {
            return q.Where(x =>
                x.Estado != null &&
                x.Estado.Codigo != null &&
                EstadosTerminados.Contains(x.Estado.Codigo.ToUpper()));
        }

        private async Task<(List<SolicitudPersonalResponse> Items, int TotalCount)> ObtenerPaginaAsync(
            IQueryable<SolicitudPersonal> consulta, SolicitudPersonalRequest request)
        {
            var page = Math.Max(1, request.Page);
            var pageSize = Math.Clamp(request.PageSize, 1, 100);
            var totalCount = await consulta.CountAsync();

            if (request.SoloConteo)
            {
                EnrichWideEvent("GetConteo", count: totalCount);
                return ([], totalCount);
            }

            var q = request.OrderBy?.ToLower() switch
            {
                "folio" => request.OrderDirection?.ToLower() == "asc"
                    ? consulta.OrderBy(x => x.Folio)
                    : consulta.OrderByDescending(x => x.Folio),
                "fechacreacion" => request.OrderDirection?.ToLower() == "asc"
                    ? consulta.OrderBy(x => x.FechaCreacion)
                    : consulta.OrderByDescending(x => x.FechaCreacion),
                _ => consulta.OrderByDescending(x => x.FechaCreacion)
            };

            var items = await q
                .AsNoTracking()
                .Include(x => x.Estado)
                .Include(x => x.Empresa)
                .Include(x => x.Sucursal)
                .Include(x => x.Area)
                .Include(x => x.TipoSolicitud)
                .Skip((page - 1) * pageSize)
                .Take(pageSize)
                .ToListAsync();

            var userIds = items.Select(o => o.IdUsuarioCreador)
                .Concat(items.Select(o => o.IdUsuarioSolicitante ?? o.IdUsuarioCreador))
                .Distinct()
                .ToList();
            var usuariosInfo = await _asokamContext.Usuarios.AsNoTracking()
                .Where(u => userIds.Contains(u.IdUsuario))
                .ToDictionaryAsync(u => u.IdUsuario, u => new RhMappings.UsuarioInfo(u.NombreCompleto ?? u.SamAccountName ?? $"Usuario {u.IdUsuario}", u.Puesto));

            var empleadosInfo = await ObtenerEmpleadosAsistenciasAsync(userIds);

            var pasoIds = items.Select(o => o.IdPasoActual).Distinct().ToList();

            var pasoNombre = pasoIds.Any()
                ? await _context.WorkflowPasos
                    .Where(u => pasoIds.Contains(u.IdPaso))
                    .Select(p => p.NombrePaso)
                    .FirstOrDefaultAsync()
                : null;

            var result = new List<SolicitudPersonalResponse>();
            foreach (var item in items)
            {
                var dto = item.ToResponse(item.TipoSolicitud, usuariosInfo, pasoNombre, item.Estado?.Codigo, empleadosInfo);
                result.Add(dto);
            }

            return (result, totalCount);
        }

        private async Task<SolicitudPersonalBandejaResumen> CalcularResumenAsync(
            SolicitudPersonalRequest request,
            IQueryable<SolicitudPersonal> consulta,
            List<int> pasosParticipante,
            int totalCount)
        {
            var resumen = new SolicitudPersonalBandejaResumen
            {
                Total = totalCount,
            };

            if (request.SoloPendientes)
            {
                var limite = DateTime.Today.AddDays(-7);
                var filas = await consulta
                    .GroupBy(x => new
                    {
                        PendienteFirma =
                            x.IdPasoActual != null &&
                            pasosParticipante.Contains(x.IdPasoActual.Value) &&
                            x.IdEstado != 1,
                        Antigua = x.FechaCreacion.Date <= limite,
                    })
                    .Select(grupo => new
                    {
                        grupo.Key.PendienteFirma,
                        grupo.Key.Antigua,
                        Total = grupo.Count(),
                    })
                    .ToListAsync();

                resumen.PendientesFirma = filas
                    .Where(fila => fila.PendienteFirma)
                    .Sum(fila => fila.Total);
                resumen.SinAvanzar7 = filas
                    .Where(fila => fila.Antigua)
                    .Sum(fila => fila.Total);
                return resumen;
            }

            var conteosPorEstado = await consulta
                .Where(x => x.Estado != null && x.Estado.Codigo != null)
                .GroupBy(x => x.Estado!.Codigo!)
                .Select(grupo => new { Codigo = grupo.Key, Total = grupo.Count() })
                .ToListAsync();

            resumen.Cerradas = conteosPorEstado
                .FirstOrDefault(c => c.Codigo == "CERRADA")?.Total ?? 0;
            resumen.Canceladas = conteosPorEstado
                .FirstOrDefault(c => c.Codigo == "CANCELADA")?.Total ?? 0;
            resumen.Rechazadas = conteosPorEstado
                .FirstOrDefault(c => c.Codigo == "RECHAZADA")?.Total ?? 0;

            return resumen;
        }

        public async Task<ErrorOr<SolicitudPersonalResponse>> GetByIdAsync(int id)
        {
            try
            {
                var soli = await _repository.GetWithDetalleAsync(id);

                if (soli is null)
                {
                    EnrichWideEvent("GetById", entityId: id, notFound: true);
                    return CommonErrors.NotFound("SolicitudPersonal", id.ToString());
                }

                var paso = soli.IdPasoActual.HasValue
                    ? await _context.WorkflowPasos
                        .Where(p => p.IdPaso == soli.IdPasoActual.Value)
                        .Select(p => p.NombrePaso)
                        .FirstOrDefaultAsync()
                    : null;

                var userIds = new List<int> { soli.IdUsuarioCreador, soli.IdUsuarioSolicitante ?? soli.IdUsuarioCreador };
                var usuariosInfo = await _asokamContext.Usuarios.AsNoTracking()
                    .Where(u => userIds.Contains(u.IdUsuario))
                    .ToDictionaryAsync(u => u.IdUsuario, u => new RhMappings.UsuarioInfo(u.NombreCompleto ?? u.SamAccountName ?? $"Usuario {u.IdUsuario}", u.Puesto));

                var empleadosInfo = await ObtenerEmpleadosAsistenciasAsync(userIds);

                var tipo = await _tipoRepository.GetByIdAsync(soli.IdTipoSolicitud);

                var response = soli.ToResponse(tipo, usuariosInfo, paso, soli.Estado?.Codigo, empleadosInfo);

                await EnriquecerDetalleConChecadosAsync(response, soli, tipo);

                if (tipo is not null
                    && string.Equals(tipo.Clave, "vacaciones", StringComparison.OrdinalIgnoreCase)
                    && soli.FechaInicio.HasValue && soli.FechaFin.HasValue)
                {
                    var fechasDetalle = soli.Detalle.Select(d => d.Fecha).ToList();
                    var fechasConsumo = fechasDetalle.Count > 0
                        ? await ObtenerFechasQueConsumenSaldoAsync(_context, soli.IdEmpresa, fechasDetalle)
                        : await ObtenerFechasQueConsumenSaldoAsync(_context, soli.IdEmpresa, soli.FechaInicio.Value, soli.FechaFin.Value);

                    var idUsuarioSaldo = soli.IdUsuarioSolicitante ?? soli.IdUsuarioCreador;
                    var empleado = await _empleadoRepository.ObtenerEmpleadoPorUsuarioAsync(idUsuarioSaldo);
                    var fechaIngreso = empleado?.Fechaingreso ?? soli.FechaInicio.Value;
                    var mesesLimiteDisfrute = await VacacionesPeriodoHelper.ObtenerMesesLimiteDisfruteAsync(_configuracion);

                    var periodos = fechasConsumo
                        .GroupBy(f => VacacionesPeriodoHelper.CalcularPeriodo(fechaIngreso, f, mesesLimiteDisfrute))
                        .Select(g => new { Periodo = g.Key, Dias = g.Count() })
                        .OrderBy(g => g.Periodo.Inicio)
                        .ToList();

                    var idsPeriodos = periodos.Select(p => p.Periodo.Inicio).ToList();
                    var saldos = await _context.SaldosVacacionesPeriodos
                        .AsNoTracking()
                        .Where(s => s.IdUsuario == idUsuarioSaldo && s.Activo && idsPeriodos.Contains(s.FechaInicioPeriodo))
                        .Select(s => new { s.FechaInicioPeriodo, s.DiasPendientes, s.DiasAjustadosArrastre })
                        .ToDictionaryAsync(s => s.FechaInicioPeriodo, s => s);

                    var saldoDisponibleActual = await _context.SaldosVacacionesPeriodos
                        .AsNoTracking()
                        .Where(s => s.IdUsuario == idUsuarioSaldo && s.Activo
                            && s.FechaLimiteDisfrute >= DateTime.Today)
                        .Select(s => new { s.DiasPendientes, s.DiasAjustadosArrastre })
                        .ToListAsync();

                    var tieneArrastre = await _context.SaldosVacacionesPeriodos
                        .AsNoTracking()
                        .AnyAsync(s => s.IdUsuario == idUsuarioSaldo && s.Activo && s.DiasAjustadosArrastre > 0);

                    var arrastre = tieneArrastre
                        ? await _context.SaldosVacacionesArrastres
                            .AsNoTracking()
                            .Where(a => a.IdUsuario == idUsuarioSaldo && a.Activo)
                            .SumAsync(a => (decimal?)a.DiasRestante) ?? 0m
                        : 0m;

                    var detallePeriodos = periodos.Select(p =>
                    {
                        saldos.TryGetValue(p.Periodo.Inicio, out var saldoPeriodo);
                        var pendientes = (saldoPeriodo?.DiasPendientes ?? 0m)
                            - (saldoPeriodo?.DiasAjustadosArrastre ?? 0m);
                        var resultantePeriodo = pendientes - p.Dias;
                        return new SaldoVacacionesSolicitudPeriodoDto
                        {
                            NumeroPeriodo = p.Periodo.NumeroPeriodo,
                            FechaInicioPeriodo = p.Periodo.Inicio,
                            FechaFinPeriodo = p.Periodo.Fin,
                            Periodo = VacacionesPeriodoHelper.EtiquetaPeriodo(p.Periodo.Inicio, p.Periodo.Fin),
                            DiasPendientes = pendientes,
                            DiasQueDescuentan = p.Dias,
                            SaldoResultante = resultantePeriodo,
                            QuedaNegativo = resultantePeriodo < 0
                        };
                    }).ToList();

                    var diasQueDescuentan = fechasConsumo.Count;
                    var diasPendientesTotal = saldoDisponibleActual
                        .Sum(s => s.DiasPendientes - s.DiasAjustadosArrastre) + arrastre;
                    var resultante = diasPendientesTotal - diasQueDescuentan;

                    response.SaldoVacaciones = new SaldoVacacionesSolicitudDto
                    {
                        Periodos = detallePeriodos,
                        DiasArrastre = arrastre,
                        DiasPendientes = diasPendientesTotal,
                        DiasQueDescuentan = diasQueDescuentan,
                        SaldoResultante = resultante,
                        QuedaNegativo = resultante < 0
                    };
                }

                EnrichWideEvent("GetById", entityId: id);
                return response;
            }
            catch (Exception ex)
            {
                EnrichWideEvent("GetById", entityId: id, exception: ex);
                return CommonErrors.DatabaseError("obtener la solicitud de personal");
            }
        }

        private async Task EnriquecerDetalleConChecadosAsync(
            SolicitudPersonalResponse response,
            SolicitudPersonal solicitud,
            TipoSolicitud? tipo)
        {
            if (tipo?.Categoria != CategoriaSolicitud.Incidencia || response.Detalle.Count == 0)
                return;

            var idUsuario = solicitud.IdUsuarioSolicitante ?? solicitud.IdUsuarioCreador;
            var nomina = await _empleadoRepository.ResolverNominaPorUsuarioAsync(idUsuario);
            if (!nomina.HasValue)
                return;

            var fechas = response.Detalle.Select(d => d.Fecha.Date).Distinct().ToList();
            var fechaMinima = fechas.Min();
            var fechaMaxima = fechas.Max().AddDays(1);

            var registros = await _incidenciasRepository.GetQueryable()
                .Where(x => x.Nomina == nomina.Value && x.Fecha >= fechaMinima && x.Fecha < fechaMaxima)
                .Select(x => new { x.Fecha, x.Entrada, x.Entro, x.Salida, x.Salio })
                .ToListAsync();

            var porFecha = registros
                .GroupBy(x => x.Fecha.Date)
                .ToDictionary(g => g.Key, g => g.First());

            foreach (var detalle in response.Detalle)
            {
                if (!porFecha.TryGetValue(detalle.Fecha.Date, out var registro))
                    continue;

                detalle.Entrada = registro.Entrada;
                detalle.Entro = registro.Entro;
                detalle.Salida = registro.Salida;
                detalle.Salio = registro.Salio;
            }
        }

        private static (DateTime inicio, DateTime fin) CalcularRangoPeriodo(string periodo)
        {
            var hoy = DateTime.Today;
            var yyyy = hoy.Year;
            var mm = hoy.Month;
            var dd = hoy.Day;
            var ultimoDiaMes = new DateTime(yyyy, mm, 1).AddMonths(1).AddDays(-1).Day;

            DateTime inicio;
            DateTime fin;

            switch (periodo?.ToLowerInvariant())
            {
                case "hoy":
                    inicio = fin = hoy;
                    break;
                case "esta-semana":
                    {
                        var dow = (int)hoy.DayOfWeek;
                        var diff = (dow + 6) % 7;
                        inicio = hoy.AddDays(-diff);
                        fin = inicio.AddDays(6);
                        break;
                    }
                case "esta-quincena":
                    if (dd <= 15)
                    {
                        inicio = new DateTime(yyyy, mm, 1);
                        fin = new DateTime(yyyy, mm, 15);
                    }
                    else
                    {
                        inicio = new DateTime(yyyy, mm, 16);
                        fin = new DateTime(yyyy, mm, ultimoDiaMes);
                    }
                    break;
                case "quincena-anterior":
                    if (dd <= 15)
                    {
                        var ultimoDiaMesAnterior = new DateTime(yyyy, mm, 1).AddDays(-1).Day;
                        inicio = new DateTime(yyyy, mm - 1, 16);
                        fin = new DateTime(yyyy, mm - 1, ultimoDiaMesAnterior);
                    }
                    else
                    {
                        inicio = new DateTime(yyyy, mm, 1);
                        fin = new DateTime(yyyy, mm, 15);
                    }
                    break;
                case "este-mes":
                    inicio = new DateTime(yyyy, mm, 1);
                    fin = new DateTime(yyyy, mm, ultimoDiaMes);
                    break;
                case "mes-anterior":
                    {
                        var ultimoDiaMesAnterior = new DateTime(yyyy, mm, 1).AddDays(-1).Day;
                        inicio = new DateTime(yyyy, mm - 1, 1);
                        fin = new DateTime(yyyy, mm - 1, ultimoDiaMesAnterior);
                        break;
                    }
                case "personalizado":
                default:
                    return (DateTime.MinValue, DateTime.MinValue);
            }

            if (fin > hoy)
                fin = hoy;

            return (inicio, fin);
        }

        public async Task<ErrorOr<SolicitudPersonalResponse>> CreateAsync(
            CreateSolicitudPersonalRequest request, int idUsuario, bool puedeCrearParaOtro, CancellationToken ct = default)
        {
            try
            {
                var firmaValidacion = await ValidarFirmaUsuarioAsync(idUsuario);
                if (firmaValidacion.IsError)
                    return firmaValidacion.Errors;

                var idUsuarioSolicitante = request.IdUsuarioSolicitante ?? idUsuario;

                if (idUsuarioSolicitante != idUsuario && !puedeCrearParaOtro)
                    return Error.Forbidden("solicitud_personal.crear_para_otro", "No tiene permiso para crear solicitudes para otro usuario.");

                var solicitante = await _adminRepository.GetUsuarioDetalleAsync(idUsuarioSolicitante);
                if (solicitante is null)
                    return CommonErrors.NotFound("Empleado", idUsuarioSolicitante.ToString());

                var tipo = await _tipoRepository.GetByIdAsync(request.IdTipoSolicitud);
                if (tipo is null)
                    return CommonErrors.NotFound("TipoSolicitud", request.IdTipoSolicitud.ToString());

                var motivoValidado = ValidarMotivo(request.Motivo);
                if (motivoValidado.IsError)
                    return motivoValidado.FirstError;

                if (tipo.PideDiasSolicitados)
                {
                    if (!request.DiasSolicitados.HasValue || request.DiasSolicitados.Value < 1)
                        return CommonErrors.Validation("DiasSolicitados", "Debe indicar al menos 1 día solicitado.");
                    if (!request.FechaInicio.HasValue)
                        return CommonErrors.Validation("FechaInicio", "La fecha de inicio es requerida.");

                    var fechaFinCalculada = request.FechaInicio.Value.Date.AddDays(request.DiasSolicitados.Value - 1);
                    request.FechaFin = fechaFinCalculada;
                    request.Detalle = ExpandirDiasSolicitados(request.FechaInicio.Value, request.DiasSolicitados.Value);
                }

                var validacionLimite = await ValidarLimitePorPeriodoAsync(idUsuarioSolicitante, tipo);
                if (validacionLimite.IsError)
                    return validacionLimite.FirstError;

                var workflow = await _workflowResolver.ResolveWorkflowIdAsync(
                    CodigoProceso.SOLICITUD_PERSONAL,
                    new Dictionary<string, int?>
                    {
                        ["USUARIO"] = idUsuarioSolicitante,
                        ["EMPRESA"] = solicitante.IdEmpresa,
                        ["SUCURSAL"] = solicitante.IdSucursal,
                        ["AREA"] = solicitante.IdArea,
                        ["CATEGORIA"] = (int)tipo.Categoria,
                        ["TIPO_SOLICITUD"] = request.IdTipoSolicitud
                    });
                if (workflow is null)
                    return CommonErrors.NotFound("Workflow", CodigoProceso.SOLICITUD_PERSONAL);

                if (tipo.RequiereFechaFin && !tipo.PideDiasSolicitados && !request.FechaFin.HasValue)
                    return CommonErrors.Validation("FechaFin", "Este tipo de solicitud requiere fecha fin.");
                if (tipo.RequiereFechaRegreso && !request.FechaRegreso.HasValue)
                    return CommonErrors.Validation("FechaRegreso", "Este tipo de solicitud requiere fecha de regreso.");
                if (tipo.RequiereLugarComision && string.IsNullOrWhiteSpace(request.LugarComision))
                    return CommonErrors.Validation("LugarComision", "Este tipo de solicitud requiere lugar de comisión.");
                if (tipo.RequiereReposicionTiempo && !request.FechaReposicion.HasValue)
                    return CommonErrors.Validation("FechaReposicion", "Este tipo de solicitud requiere fecha de reposición.");

                var validacionFechas = await ValidarFechasPermitidas(tipo, request.Detalle.Select(d => d.Fecha), idUsuarioSolicitante, ct);
                if (validacionFechas.IsError)
                    return validacionFechas.FirstError;

                if (request.FechaInicio.HasValue)
                {
                    validacionFechas = await ValidarFechasPermitidas(tipo, new[] { request.FechaInicio.Value }, idUsuarioSolicitante, ct);
                    if (validacionFechas.IsError)
                        return validacionFechas.FirstError;
                }

                if (tipo.Categoria == CategoriaSolicitud.Incidencia)
                {
                    var validacionDescuentos = await ValidarDescuentosJustificadosAsync(
                        idUsuarioSolicitante, request.Detalle.Select(d => d.Fecha), null, ct);
                    if (validacionDescuentos.IsError)
                        return validacionDescuentos.FirstError;
                }

                var pasoInicial = workflow.Pasos.FirstOrDefault(p => p.EsInicio && p.Activo);
                if (pasoInicial is null)
                    return CommonErrors.Conflict("Workflow", "El workflow no tiene paso inicial.");

                var estadoInicial = await _context.WorkflowEstados
                    .FirstOrDefaultAsync(e => e.Codigo == "CREADA" && e.Activo);
                if (estadoInicial is null)
                    return CommonErrors.NotFound("WorkflowEstado", "CREADA");

                var folio = await _repository.GenerarFolioAsync(tipo.Categoria);

                var solicitud = new SolicitudPersonal
                {
                    Folio = folio,
                    IdWorkflow = workflow.IdWorkflow,
                    IdPasoActual = pasoInicial.IdPaso,
                    IdEstado = estadoInicial.IdEstado,
                    IdUsuarioCreador = idUsuario,
                    IdUsuarioSolicitante = idUsuarioSolicitante,
                    IdTipoSolicitud = request.IdTipoSolicitud,
                    IdEmpresa = solicitante.IdEmpresa,
                    IdSucursal = solicitante.IdSucursal,
                    IdArea = solicitante.IdArea,
                    Motivo = motivoValidado.Value,
                    LugarComision = request.LugarComision,
                    FechaReposicion = request.FechaReposicion,
                    FechaRegreso = request.FechaRegreso,
                    FechaCreacion = DateTime.Now
                };

                var detalleSoli = request.Detalle.Select(d => new SolicitudPersonalDetalle
                {
                    IdSolicitud = solicitud.IdSolicitud,
                    Fecha = d.Fecha,
                    Comentario = d.Comentario,
                    FechaCreacion = DateTime.Now
                }).ToList();

                if (detalleSoli.Any())
                {
                    solicitud.Detalle = new List<SolicitudPersonalDetalle>(detalleSoli);
                    CalcularFechas(solicitud, tipo, detalleSoli);
                }
                else
                {
                    solicitud.FechaInicio = request.FechaInicio;
                    solicitud.FechaFin = request.FechaFin;
                    solicitud.FechaRegreso = request.FechaRegreso;

                    if (solicitud.FechaInicio.HasValue && solicitud.FechaFin.HasValue)
                    {
                        var dias = (solicitud.FechaFin.Value.Date - solicitud.FechaInicio.Value.Date).Days + 1;
                        solicitud.DiasSolicitados = dias > 0 ? dias : 1;
                    }
                    else if (solicitud.FechaInicio.HasValue)
                    {
                        solicitud.DiasSolicitados = 1;
                    }
                }

                await _repository.AddAsync(solicitud);

                var accionInicial = pasoInicial.AccionesOrigen?.OrderBy(a => a.IdAccion).FirstOrDefault();

                if (accionInicial is not null)
                {
                    var firmasAlCrear = await _context.UsuariosDetalle
                        .AsNoTracking()
                        .Where(ud => ud.IdUsuario == idUsuario || ud.IdUsuario == (solicitud.IdUsuarioSolicitante ?? 0))
                        .Select(ud => new { ud.IdUsuario, ud.FirmaPathCifrada })
                        .ToDictionaryAsync(ud => ud.IdUsuario, ud => ud.FirmaPathCifrada, ct);

                    var snapshot = new Dictionary<string, object?>
                    {
                        ["idWorkflow"] = workflow.IdWorkflow,
                        ["idPasoAnterior"] = null,
                        ["idPasoNuevo"] = solicitud.IdPasoActual,
                        ["idEstadoNuevo"] = solicitud.IdEstado,
                        ["datosAdicionales"] = null,
                        ["firmaArchivo"] = firmasAlCrear.GetValueOrDefault(idUsuario),
                        ["firmaSolicitanteArchivo"] = firmasAlCrear.GetValueOrDefault(solicitud.IdUsuarioSolicitante ?? 0)
                    };

                    var comentarioCreacion = $"{motivoValidado.Value} ({(tipo.RequiereDocumentacion ? "pendiente de documentación" : "solicitud creada")})";

                    _context.WorkflowBitacoras.Add(new WorkflowBitacora
                    {
                        TipoEntidad = CodigoProceso.SOLICITUD_PERSONAL,
                        IdEntidad = solicitud.IdSolicitud,
                        IdOrden = null,
                        IdWorkflow = workflow.IdWorkflow,
                        IdPaso = pasoInicial.IdPaso,
                        IdAccion = accionInicial.IdAccion,
                        IdUsuario = idUsuario,
                        Comentario = comentarioCreacion,
                        DatosSnapshot = System.Text.Json.JsonSerializer.Serialize(snapshot),
                        FechaEvento = solicitud.FechaCreacion
                    });

                    await _context.SaveChangesAsync(ct);
                }

                var accionEnviar = pasoInicial.AccionesOrigen?
                    .Where(a => a.Activo && a.TipoAccion?.Codigo == "ENVIAR")
                    .OrderBy(a => a.IdAccion)
                    .FirstOrDefault();

                var accionCerrar = pasoInicial.AccionesOrigen?
                    .Where(a => a.Activo && a.TipoAccion?.Codigo == "CERRAR")
                    .OrderBy(a => a.IdAccion)
                    .FirstOrDefault();

                var idsAccionesIniciales = pasoInicial.AccionesOrigen?
                    .Select(a => a.IdAccion)
                    .ToList() ?? new List<int>();
                var requiereDocumentosParaEnviar = false;
                if (idsAccionesIniciales.Count > 0)
                {
                    var handlersDocumento = await _context.WorkflowAccionHandlers
                        .AsNoTracking()
                        .Where(h => idsAccionesIniciales.Contains(h.IdAccion)
                            && h.Activo && h.Requerido
                            && (h.HandlerKey == "Archivo" || h.HandlerKey == "Document"))
                        .ToListAsync(ct);

                    foreach (var handler in handlersDocumento)
                    {
                        if (await _handlerConditionEvaluator.AplicaAsync(
                                handler.ConfiguracionJson, solicitud, CodigoProceso.SOLICITUD_PERSONAL, ct))
                        {
                            requiereDocumentosParaEnviar = true;
                            break;
                        }
                    }
                }

                if (accionEnviar is not null && !tipo.RequiereDocumentacion && !requiereDocumentosParaEnviar)
                {
                    var firmaResult = await _firmasService.FirmarAsync(
                        solicitud.IdSolicitud,
                        new FirmarRequest
                        {
                            IdAccion = accionEnviar.IdAccion,
                            Comentario = $"{motivoValidado.Value} (envío automático)"
                        },
                        idUsuario);

                    if (firmaResult.IsError)
                        return firmaResult.Errors;

                }

                var userIds = new List<int> { solicitud.IdUsuarioCreador, solicitud.IdUsuarioSolicitante ?? solicitud.IdUsuarioCreador };
                var usuariosInfo = await _asokamContext.Usuarios.AsNoTracking()
                    .Where(u => userIds.Contains(u.IdUsuario))
                    .ToDictionaryAsync(u => u.IdUsuario, u => new RhMappings.UsuarioInfo(u.NombreCompleto ?? u.SamAccountName ?? $"Usuario {u.IdUsuario}", u.Puesto));

                var empleadosInfo = await ObtenerEmpleadosAsistenciasAsync(userIds);

                var estadoFinal = await _context.WorkflowEstados.FindAsync(solicitud.IdEstado);
                var pasoFinal = solicitud.IdPasoActual.HasValue
                    ? await _context.WorkflowPasos
                        .Where(p => p.IdPaso == solicitud.IdPasoActual.Value)
                        .Select(p => p.NombrePaso)
                        .FirstOrDefaultAsync(ct)
                    : null;

                if (estadoFinal is not null)
                    solicitud.Estado = estadoFinal;

                EnrichWideEvent("Create", entityId: solicitud.IdSolicitud, nombre: solicitud.Folio);
                return solicitud.ToResponse(tipo, usuariosInfo, pasoFinal, estadoFinal?.Codigo, empleadosInfo);
            }
            catch (DbUpdateException ex)
            {
                EnrichWideEvent("Create", exception: ex);
                return CommonErrors.DatabaseError("guardar la solicitud de personal");
            }
            catch (Exception ex)
            {
                EnrichWideEvent("Create", exception: ex);
                return CommonErrors.InternalServerError("Error inesperado al crear la solicitud de personal.");
            }
        }

        public async Task<ErrorOr<SolicitudPersonalResponse>> UpdateAsync(
            int id, CreateSolicitudPersonalRequest request, int idUsuario, CancellationToken ct = default)
        {
            try
            {
                var firmaValidacion = await ValidarFirmaUsuarioAsync(idUsuario);
                if (firmaValidacion.IsError)
                    return firmaValidacion.Errors;

                var soli = await _repository.GetWithDetalleAsync(id);
                if (soli == null)
                    return CommonErrors.NotFound("SolicitudPersonal", id.ToString());

                if (soli.IdUsuarioCreador != idUsuario)
                    return CommonErrors.Conflict("SolicitudPersonal", "Solo el creador de la solicitud puede modificarla.");

                if (soli.Estado?.Codigo != "CREADA")
                    return CommonErrors.Conflict("SolicitudPersonal", "Solo se pueden editar solicitudes en estado Creada.");

if (soli.IdTipoSolicitud != request.IdTipoSolicitud)
                    return CommonErrors.Conflict("SolicitudPersonal", "No se puede cambiar el tipo de solicitud, necesita crear una nueva.");

                var idUsuarioSolicitante = soli.IdUsuarioSolicitante ?? soli.IdUsuarioCreador;

                var solicitante = await _adminRepository.GetUsuarioDetalleAsync(idUsuarioSolicitante);
                if (solicitante is null)
                    return CommonErrors.NotFound("Empleado", idUsuarioSolicitante.ToString());

                var tipo = await _tipoRepository.GetByIdAsync(request.IdTipoSolicitud);
                if (tipo is null)
                    return CommonErrors.NotFound("TipoSolicitud", request.IdTipoSolicitud.ToString());

                var motivoValidado = ValidarMotivo(request.Motivo);
                if (motivoValidado.IsError)
                    return motivoValidado.FirstError;

                var validacionLimite = await ValidarLimitePorPeriodoAsync(idUsuarioSolicitante, tipo, soli.IdSolicitud);
                if (validacionLimite.IsError)
                    return validacionLimite.FirstError;

                if (tipo.PideDiasSolicitados)
                {
                    if (!request.DiasSolicitados.HasValue || request.DiasSolicitados.Value < 1)
                        return CommonErrors.Validation("DiasSolicitados", "Debe indicar al menos 1 día solicitado.");
                    if (!request.FechaInicio.HasValue)
                        return CommonErrors.Validation("FechaInicio", "La fecha de inicio es requerida.");

                    var fechaFinCalculada = request.FechaInicio.Value.Date.AddDays(request.DiasSolicitados.Value - 1);
                    request.FechaFin = fechaFinCalculada;
                    request.Detalle = ExpandirDiasSolicitados(request.FechaInicio.Value, request.DiasSolicitados.Value);
                }

                var validacionFechasUpdate = await ValidarFechasPermitidas(tipo, request.Detalle.Select(d => d.Fecha), idUsuarioSolicitante, ct);
                if (validacionFechasUpdate.IsError)
                    return validacionFechasUpdate.FirstError;

                if (request.FechaInicio.HasValue)
                {
                    validacionFechasUpdate = await ValidarFechasPermitidas(tipo, new[] { request.FechaInicio.Value }, idUsuarioSolicitante, ct);
                    if (validacionFechasUpdate.IsError)
                        return validacionFechasUpdate.FirstError;
                }

                if (tipo.Categoria == CategoriaSolicitud.Incidencia)
                {
                    var validacionDescuentos = await ValidarDescuentosJustificadosAsync(
                        idUsuarioSolicitante, request.Detalle.Select(d => d.Fecha), soli.IdSolicitud, ct);
                    if (validacionDescuentos.IsError)
                        return validacionDescuentos.FirstError;
                }

                soli.IdEmpresa = solicitante.IdEmpresa;
                soli.IdSucursal = solicitante.IdSucursal;
                soli.IdArea = solicitante.IdArea;
                soli.IdTipoSolicitud = request.IdTipoSolicitud;
                soli.Motivo = motivoValidado.Value;
                soli.LugarComision = request.LugarComision;
                soli.FechaReposicion = request.FechaReposicion;
                soli.FechaModificacion = DateTime.Now;
                soli.FechaRegreso = request.FechaRegreso;

                var nuevos = request.Detalle.Select(d => new SolicitudPersonalDetalle
                {
                    IdSolicitud = id,
                    Fecha = d.Fecha,
                    Comentario = d.Comentario,
                    FechaCreacion = DateTime.Now
                }).ToList();

                if (nuevos.Any())
                {
                    soli.Detalle = nuevos;
                    var tipoActual = await _tipoRepository.GetByIdAsync(soli.IdTipoSolicitud);
                    if (tipoActual is not null)
                        CalcularFechas(soli, tipoActual, nuevos);
                }
                else
                {
                    soli.Detalle = new List<SolicitudPersonalDetalle>();
                    soli.FechaInicio = request.FechaInicio;
                    soli.FechaFin = request.FechaFin;

                    if (soli.FechaInicio.HasValue && soli.FechaFin.HasValue)
                    {
                        var dias = (soli.FechaFin.Value.Date - soli.FechaInicio.Value.Date).Days + 1;
                        soli.DiasSolicitados = dias > 0 ? dias : 1;
                    }
                    else if (soli.FechaInicio.HasValue)
                    {
                        soli.DiasSolicitados = 1;
                    }
                    else
                    {
                        soli.DiasSolicitados = null;
                    }
                }

                await _repository.UpdateAsync(soli);

                var empleadosInfo = await ObtenerEmpleadosAsistenciasAsync(
                    new[] { soli.IdUsuarioSolicitante ?? soli.IdUsuarioCreador });

                EnrichWideEvent("Update", entityId: soli.IdSolicitud, nombre: soli.Folio);
                return soli.ToResponse(tipo, null, null, null, empleadosInfo);
            }
            catch (DbUpdateException ex)
            {
                EnrichWideEvent("Update", exception: ex);
                return CommonErrors.DatabaseError("actualizar la solicitud de personal");
            }
            catch (Exception ex)
            {
                EnrichWideEvent("Update", exception: ex);
                return CommonErrors.InternalServerError("Error inesperado al actualizar la solicitud de personal.");
            }
        }

        public async Task<ErrorOr<bool>> DeleteAsync(int id)
        {
            try
            {
                var soli = await _repository.GetWithDetalleAsync(id);
                if (soli is null)
                {
                    EnrichWideEvent("Delete", entityId: id, notFound: true);
                    return CommonErrors.NotFound("SolicitudPersonal", id.ToString());
                }

                if (soli.FechaEnvio.HasValue)
                    return CommonErrors.Conflict("SolicitudPersonal", "No se pueden eliminar solicitudes enviadas.");

                var eliminado = await _repository.DeleteAsync(soli);
                if (!eliminado)
                {
                    EnrichWideEvent("Delete", entityId: id, deleteFailed: true);
                    return CommonErrors.DeleteFailed("SolicitudPersonal");
                }

                EnrichWideEvent("Delete", entityId: id, nombre: soli.Folio);
                return true;
            }
            catch (Exception ex)
            {
                EnrichWideEvent("Delete", entityId: id, exception: ex);
                return CommonErrors.DatabaseError("eliminar la solicitud de personal");
            }
        }

        private async Task<ErrorOr<Success>> ValidarFirmaUsuarioAsync(int idUsuario)
        {
            var tieneFirma = await _profileService.HasFirmaAsync(idUsuario);
            if (tieneFirma.IsError)
                return tieneFirma.Errors;

            if (!tieneFirma.Value)
                return CommonErrors.Validation("Firma", "El usuario no tiene una firma digital registrada. Cárguela en Configuración > Perfil para continuar.");

            return Result.Success;
        }

        private async Task<ErrorOr<Success>> ValidarFechasPermitidas(
            TipoSolicitud tipo,
            IEnumerable<DateTime> fechas,
            int idUsuario,
            CancellationToken ct = default)
        {
            var fechasLista = fechas.Select(f => f.Date).Distinct().ToList();
            if (!fechasLista.Any())
                return Result.Success;

            var hoy = DateTime.Today;

            var empleado = tipo.TomaEnCuentaChecado
                ? await _empleadoRepository.ObtenerEmpleadoPorUsuarioAsync(idUsuario, ct)
                : null;

            bool aplicaRestriccionesFechas = !(tipo.TomaEnCuentaChecado &&
                empleado?.Checa?.Trim().Equals("No", StringComparison.OrdinalIgnoreCase) == true);

            if (aplicaRestriccionesFechas)
            {
                foreach (var fecha in fechasLista)
                {
                    if (!tipo.PermiteFechasPasadas && fecha.Date <= hoy)
                        return CommonErrors.Validation("Fecha", $"El tipo de solicitud '{tipo.Nombre}' no permite fechas pasadas.");
                    if (!tipo.PermiteFechasFuturas && fecha.Date > hoy)
                        return CommonErrors.Validation("Fecha", $"El tipo de solicitud '{tipo.Nombre}' no permite fechas futuras.");
                }
            }

            if (tipo.RequiereIncidenciasExistentes)
            {
                var nomina = await _empleadoRepository.ResolverNominaPorUsuarioAsync(idUsuario, ct);
                if (!nomina.HasValue)
                    return CommonErrors.Validation("Empleado", "No se encontró la nómina del empleado para validar incidencias.");

                var fechaMin = fechasLista.Min();
                var fechaMax = fechasLista.Max();

                var fechasConIncidencias = await _incidenciasRepository.GetQueryable()
                    .Where(i => i.Nomina == nomina.Value
                        && i.Fecha >= fechaMin
                        && i.Fecha <= fechaMax
                        && ((i.MsgError != null && i.MsgError != "")
                            || (i.IncidenciaEntrada != null && i.IncidenciaEntrada != "")
                            || (i.IncidenciaSalida != null && i.IncidenciaSalida != "")))
                    .Select(i => i.Fecha.Date)
                    .Distinct()
                    .ToListAsync(ct);

                var fechasSinIncidencias = fechasLista
                    .Where(f => !fechasConIncidencias.Contains(f))
                    .ToList();

                if (fechasSinIncidencias.Any())
                {
                    var fechasTexto = string.Join(", ", fechasSinIncidencias.Select(f => f.ToString("yyyy-MM-dd")));
                    return CommonErrors.Validation("Fecha", $"Las siguientes fechas no tienen incidencias registradas: {fechasTexto}.");
                }
            }

            return Result.Success;
        }

        private static List<SolicitudPersonalDetalleDto> ExpandirDiasSolicitados(
            DateTime fechaInicio, int diasSolicitados)
        {
            var fechas = new List<SolicitudPersonalDetalleDto>();
            var current = fechaInicio.Date;
            for (var i = 0; i < diasSolicitados; i++)
            {
                fechas.Add(new SolicitudPersonalDetalleDto { Fecha = current });
                current = current.AddDays(1);
            }
            return fechas;
        }

        private static void CalcularFechas(
            SolicitudPersonal solicitud, TipoSolicitud tipo, List<SolicitudPersonalDetalle> detalle)
        {
            if (!detalle.Any()) return;

            var fechas = detalle.Select(d => d.Fecha.Date).OrderBy(f => f).ToList();

            solicitud.FechaInicio = fechas.First();

            if (tipo.RequiereFechaFin)
                solicitud.FechaFin = fechas.Last();

            solicitud.DiasSolicitados = fechas.Count;

            if (tipo.RequiereFechaRegreso && !solicitud.FechaRegreso.HasValue)
            {
                solicitud.FechaRegreso = fechas.Last().AddDays(1);
            }
        }

        private static ErrorOr<string> ValidarMotivo(string? motivo)
        {
            var valor = motivo?.Trim();

            if (string.IsNullOrWhiteSpace(valor) || valor.Length < 10)
                return CommonErrors.Validation("Motivo", "El motivo es obligatorio y debe tener al menos 10 caracteres.");

            if (valor.Length > 500)
                return CommonErrors.Validation("Motivo", "El motivo no debe exceder 500 caracteres.");

            return valor;
        }

        private async Task<ErrorOr<Success>> ValidarLimitePorPeriodoAsync(
            int idUsuario, TipoSolicitud tipo, int? excluirIdSolicitud = null)
        {
            if (tipo.Categoria == CategoriaSolicitud.Incidencia)
                return Result.Success;

            if (!tipo.LimitePorPeriodo.HasValue)
                return Result.Success;

            var (inicio, fin, _) = PeriodoHelper.ObtenerPeriodoActual(
                DateTime.Now, tipo.PeriodoLimite ?? PeriodoHelper.Quincena);

            var vigentes = await _tipoRepository.ContarSolicitudesVigentesEnPeriodoAsync(
                idUsuario,
                tipo.IdTipoSolicitud,
                inicio,
                fin,
                new[] { WorkflowEstadoCodigo.CANCELADA, WorkflowEstadoCodigo.RECHAZADA },
                excluirIdSolicitud);

            if (vigentes >= tipo.LimitePorPeriodo.Value)
            {
                return CommonErrors.Validation(
                    "LimitePorPeriodo",
                    $"Has alcanzado el límite de {tipo.LimitePorPeriodo} solicitudes de tipo '{tipo.Nombre}' para el periodo actual.");
            }

            return Result.Success;
        }

        private async Task<ErrorOr<Success>> ValidarDescuentosJustificadosAsync(
            int idUsuario, IEnumerable<DateTime> fechas, int? excluirIdSolicitud, CancellationToken ct)
        {
            var fechasSolicitud = fechas.Select(f => f.Date).Distinct().ToList();
            if (fechasSolicitud.Count == 0)
                return Result.Success;

            var nomina = await _empleadoRepository.ResolverNominaPorUsuarioAsync(idUsuario, ct);
            if (!nomina.HasValue)
                return Result.Success;

            var meses = fechasSolicitud
                .Select(f => new DateTime(f.Year, f.Month, 1))
                .Distinct()
                .OrderBy(f => f)
                .ToList();

            var estadosRes = await ObtenerEstadosDescuentosAsync(
                nomina.Value, idUsuario, meses, excluirIdSolicitud, ct);
            if (estadosRes.IsError)
                return estadosRes.FirstError;

            foreach (var mes in meses)
            {
                var estado = estadosRes.Value[mes];
                var etiquetaMes = EtiquetaMes(mes);

                if (estado.YaCubiertos >= _limiteDescuentosJustificadosMes)
                {
                    return CommonErrors.Validation(
                        "DescuentosJustificados",
                        $"En {etiquetaMes} ya se justificaron los {_limiteDescuentosJustificadosMes} días con descuento permitidos. Ya no se pueden crear solicitudes de incidencia para ese mes; el descuento se aplicará en nómina.");
                }

                var fechasDelMes = fechasSolicitud
                    .Where(f => f.Year == mes.Year && f.Month == mes.Month)
                    .ToHashSet();

                var descuentosDeEstaSolicitud = estado.Incidencias
                    .Where(i => !i.Justificada
                        && !estado.FechasOtras.Contains(i.Fecha.Date)
                        && fechasDelMes.Contains(i.Fecha.Date))
                    .Count(i => i.IncidenciasCalculadas.Any(c => c.GeneraDescuentoTeorico));

                if (estado.YaCubiertos + descuentosDeEstaSolicitud > _limiteDescuentosJustificadosMes)
                {
                    return CommonErrors.Validation(
                        "DescuentosJustificados",
                        $"Esta solicitud justificaría {descuentosDeEstaSolicitud} día(s) con descuento en {etiquetaMes} y el máximo es {_limiteDescuentosJustificadosMes}; ya se justificaron {estado.YaCubiertos}. Ajusta los días seleccionados: solo puedes justificar {_limiteDescuentosJustificadosMes - estado.YaCubiertos} día(s) más de ese mes.");
                }
            }

            return Result.Success;
        }

        private sealed record EstadoDescuentosMes(
            List<IncidenciaChecadoResponse> Incidencias,
            HashSet<DateTime> FechasOtras,
            int YaCubiertos,
            int CubiertosPorOtrasSolicitudes,
            int PendientesPorJustificar);

        private async Task<ErrorOr<Dictionary<DateTime, EstadoDescuentosMes>>> ObtenerEstadosDescuentosAsync(
            long nomina, int idUsuario, IReadOnlyCollection<DateTime> meses, int? excluirIdSolicitud, CancellationToken ct = default)
        {
            var mesesOrdenados = meses
                .Select(m => new DateTime(m.Year, m.Month, 1))
                .Distinct()
                .OrderBy(m => m)
                .ToList();

            var inicio = mesesOrdenados.First();
            var fin = mesesOrdenados.Last().AddMonths(1).AddDays(-1);

            var incidenciasRes = await _incidenciasChecadoService.GetIncidenciasPorEmpleadoAsync(
                nomina, inicio, fin, 1000, ct);
            if (incidenciasRes.IsError)
                return incidenciasRes.FirstError;

            var fechasOtrasSolicitudes = await _context.SolicitudesPersonal
                .AsNoTracking()
                .Include(s => s.Detalle)
                .Where(s => (s.IdUsuarioSolicitante ?? s.IdUsuarioCreador) == idUsuario
                    && s.TipoSolicitud != null && s.TipoSolicitud.Categoria == CategoriaSolicitud.Incidencia
                    && s.Estado != null
                    && s.Estado.Codigo != WorkflowEstadoCodigo.CANCELADA
                    && s.Estado.Codigo != WorkflowEstadoCodigo.RECHAZADA
                    && (!excluirIdSolicitud.HasValue || s.IdSolicitud != excluirIdSolicitud.Value)
                    && (s.FechaInicio.HasValue
                        ? s.FechaInicio.Value.Date <= fin
                            && (!s.FechaFin.HasValue || s.FechaFin.Value.Date >= inicio)
                        : s.Detalle.Any(d => d.Fecha >= inicio && d.Fecha <= fin)))
                .ToListAsync(ct);

            var fechasOtras = new HashSet<DateTime>();
            foreach (var solicitud in fechasOtrasSolicitudes)
            {
                if (solicitud.Detalle.Count > 0)
                {
                    foreach (var detalle in solicitud.Detalle)
                        fechasOtras.Add(detalle.Fecha.Date);
                    continue;
                }

                if (!solicitud.FechaInicio.HasValue)
                    continue;

                var desde = solicitud.FechaInicio.Value.Date;
                var hasta = solicitud.FechaFin?.Date ?? desde;
                for (var fecha = desde; fecha <= hasta; fecha = fecha.AddDays(1))
                    fechasOtras.Add(fecha);
            }

            var estados = new Dictionary<DateTime, EstadoDescuentosMes>();
            foreach (var mes in mesesOrdenados)
            {
                var finMes = mes.AddMonths(1).AddDays(-1);
                var incidenciasMes = incidenciasRes.Value
                    .Where(i => i.Fecha.Date >= mes && i.Fecha.Date <= finMes)
                    .ToList();

                var yaCubiertos = incidenciasMes
                    .Where(i => fechasOtras.Contains(i.Fecha.Date))
                    .Count(i => i.IncidenciasCalculadas.Any(c => c.GeneraDescuentoTeorico));

                var cubiertosPorOtrasSolicitudes = incidenciasMes
                    .Where(i => !i.CubiertaPorSolicitudIncidencia
                        && (i.Justificada || i.EnTramite)
                        && i.IncidenciasCalculadas.Any(c => c.GeneraDescuentoTeorico))
                    .Select(i => i.Fecha.Date)
                    .Distinct()
                    .Count();

                var pendientesPorJustificar = incidenciasMes
                    .Where(i => i.Descuento && !i.Justificada && !i.EnTramite)
                    .Select(i => i.Fecha.Date)
                    .Distinct()
                    .Count();

                estados[mes] = new EstadoDescuentosMes(
                    incidenciasMes,
                    fechasOtras,
                    yaCubiertos,
                    cubiertosPorOtrasSolicitudes,
                    pendientesPorJustificar);
            }

            return estados;
        }

        private static string EtiquetaMes(DateTime mes)
        {
            var nombre = new System.Globalization.CultureInfo("es-MX").DateTimeFormat.GetMonthName(mes.Month);
            return $"{nombre} {mes.Year}";
        }

        internal static async Task<int> ContarDiasQueConsumenSaldoAsync(
            ApplicationDbContext context, int idEmpresa, DateTime fechaInicio, DateTime fechaFin)
        {
            var fechas = await ObtenerFechasQueConsumenSaldoAsync(context, idEmpresa, fechaInicio, fechaFin);
            return fechas.Count;
        }

        internal static async Task<int> ContarDiasQueConsumenSaldoAsync(
            ApplicationDbContext context, int idEmpresa, IEnumerable<DateTime> fechasSolicitud)
        {
            var fechas = fechasSolicitud.Select(f => f.Date).Distinct().ToList();
            var consumenSaldo = await FiltrarFechasQueConsumenSaldoAsync(context, idEmpresa, fechas);
            return consumenSaldo.Count;
        }

        internal static async Task<List<DateTime>> ObtenerFechasQueConsumenSaldoAsync(
            ApplicationDbContext context, int idEmpresa, IEnumerable<DateTime> fechasSolicitud)
        {
            var fechas = fechasSolicitud.Select(f => f.Date).Distinct().ToList();
            return await FiltrarFechasQueConsumenSaldoAsync(context, idEmpresa, fechas);
        }

        internal static async Task<List<DateTime>> ObtenerFechasQueConsumenSaldoAsync(
            ApplicationDbContext context, int idEmpresa, DateTime fechaInicio, DateTime fechaFin)
        {
            var totalDias = (fechaFin - fechaInicio).Days + 1;

            var fechas = Enumerable.Range(0, totalDias)
                .Select(d => fechaInicio.AddDays(d).Date)
                .ToList();

            return await FiltrarFechasQueConsumenSaldoAsync(context, idEmpresa, fechas);
        }

        private static async Task<List<DateTime>> FiltrarFechasQueConsumenSaldoAsync(
            ApplicationDbContext context, int idEmpresa, List<DateTime> fechas)
        {
            var diasNoConsumen = await context.DiasHabiles
                .AsNoTracking()
                .Where(d => d.Activo && !d.ConsumeSaldo && d.IdEmpresa == idEmpresa && fechas.Contains(d.Fecha))
                .Select(d => d.Fecha.Date)
                .ToHashSetAsync();

            return fechas.Where(f => !diasNoConsumen.Contains(f)).ToList();
        }

        public async Task<ErrorOr<MisLimitesResponse>> ObtenerLimitesSolicitudesAsync(int idUsuario, int idUsuarioObjetivo, bool puedeVerTodas)
        {
            try
            {
                if (idUsuarioObjetivo != idUsuario && !puedeVerTodas)
                {
                    return Error.Forbidden("solicitud_personal.puede_ver_todas", "No tiene permiso para consultar los límites de otros usuarios.");
                }

                var tipos = await _tipoRepository.GetTiposActivosAsync();
                var ahora = DateTime.Now;

                var tiposConLimite = tipos
                    .Where(t => t.LimitePorPeriodo.HasValue && t.Categoria != CategoriaSolicitud.Incidencia)
                    .ToList();
                var periodosPorTipo = tiposConLimite
                    .Select(t => (Tipo: t, Periodo: PeriodoHelper.ObtenerPeriodoActual(ahora, t.PeriodoLimite ?? PeriodoHelper.Quincena)))
                    .ToList();

                var limites = new List<LimitePorTipoResponse>();
                if (periodosPorTipo.Count > 0)
                {
                    var tipoIds = periodosPorTipo.Select(p => p.Tipo.IdTipoSolicitud).ToList();
                    var fechaMin = periodosPorTipo.Min(p => p.Periodo.inicio);
                    var fechaMax = periodosPorTipo.Max(p => p.Periodo.fin);

                    var solicitudesVigentes = await _context.SolicitudesPersonal
                        .AsNoTracking()
                        .Where(s => (s.IdUsuarioSolicitante ?? s.IdUsuarioCreador) == idUsuarioObjetivo
                            && tipoIds.Contains(s.IdTipoSolicitud)
                            && s.FechaCreacion >= fechaMin
                            && s.FechaCreacion <= fechaMax
                            && s.Estado != null
                            && s.Estado.Codigo != WorkflowEstadoCodigo.CANCELADA
                            && s.Estado.Codigo != WorkflowEstadoCodigo.RECHAZADA)
                        .Select(s => new { s.IdTipoSolicitud, s.FechaCreacion })
                        .ToListAsync();

                    foreach (var (tipo, periodo) in periodosPorTipo)
                    {
                        var usado = solicitudesVigentes
                            .Count(s => s.IdTipoSolicitud == tipo.IdTipoSolicitud
                                && s.FechaCreacion >= periodo.inicio
                                && s.FechaCreacion <= periodo.fin);

                        limites.Add(new LimitePorTipoResponse
                        {
                            IdTipoSolicitud = tipo.IdTipoSolicitud,
                            Tipo = tipo.Nombre,
                            Limite = tipo.LimitePorPeriodo!.Value,
                            Usado = usado,
                            Disponible = Math.Max(0, tipo.LimitePorPeriodo.Value - usado),
                            Periodo = periodo.etiqueta,
                            PeriodoInicio = periodo.inicio,
                            PeriodoFin = periodo.fin
                        });
                    }
                }

                string? reglasDescuentoTexto = null;
                if (tipos.Any(t => t.Categoria == CategoriaSolicitud.Incidencia))
                {
                    var nomina = await _empleadoRepository.ResolverNominaPorUsuarioAsync(idUsuarioObjetivo);
                    if (nomina.HasValue)
                    {
                        var mesesDescuentos = new[]
                        {
                            new DateTime(ahora.Year, ahora.Month, 1),
                            new DateTime(ahora.Year, ahora.Month, 1).AddMonths(-1)
                        };
                        var estadosRes = await ObtenerEstadosDescuentosAsync(
                            nomina.Value, idUsuarioObjetivo, mesesDescuentos, null);
                        if (estadosRes.IsError)
                            return estadosRes.FirstError;

                        var reglasDescuento = await _context.IncidenciasChecadoConfig
                            .AsNoTracking()
                            .Where(r => r.Activo)
                            .ToListAsync();
                        var textoReglas = ReglasDescuentoHelper.FormatearTexto(reglasDescuento);
                        reglasDescuentoTexto = string.IsNullOrWhiteSpace(textoReglas) ? null : textoReglas;

                        foreach (var mes in mesesDescuentos)
                        {
                            var estado = estadosRes.Value[mes];
                            limites.Add(new LimitePorTipoResponse
                            {
                                IdTipoSolicitud = 0,
                                Tipo = "Descuentos justificables",
                                Limite = _limiteDescuentosJustificadosMes,
                                Usado = estado.YaCubiertos,
                                Disponible = Math.Max(0, _limiteDescuentosJustificadosMes - estado.YaCubiertos),
                                CubiertosPorOtrasSolicitudes = estado.CubiertosPorOtrasSolicitudes,
                                PendientesPorJustificar = estado.PendientesPorJustificar,
                                Periodo = EtiquetaMes(mes),
                                PeriodoInicio = mes,
                                PeriodoFin = mes.AddMonths(1).AddDays(-1)
                            });
                        }
                    }
                }

                var (periodoInicio, periodoFin, periodoEtiqueta) = PeriodoHelper.ObtenerPeriodoActual(
                    ahora, PeriodoHelper.Quincena);

                var hoy = DateTime.Today;
                var periodosSaldo = await _context.SaldosVacacionesPeriodos
                    .AsNoTracking()
                    .Where(s => s.IdUsuario == idUsuarioObjetivo && s.Activo
                        && s.FechaLimiteDisfrute >= hoy)
                    .OrderBy(s => s.FechaInicioPeriodo)
                    .Select(s => new
                    {
                        s.IdSaldo,
                        s.IdUsuario,
                        s.IdEmpresa,
                        s.FechaInicioPeriodo,
                        s.FechaFinPeriodo,
                        s.FechaLimiteDisfrute,
                        s.NumeroPeriodo,
                        s.DiasGenerados,
                        s.DiasVencidos,
                        s.DiasCompensados,
                        s.DiasAjustados,
                        s.DiasAjustadosArrastre,
                        s.DiasTomados,
                        s.DiasPendientes
                    })
                    .ToListAsync();

                var saldos = new List<SaldoVacacionesResponse>();

                if (periodosSaldo.Count > 0)
                {
                    var periodoActual = periodosSaldo
                        .FirstOrDefault(s => s.FechaInicioPeriodo <= hoy && s.FechaFinPeriodo >= hoy)
                        ?? periodosSaldo.OrderByDescending(s => s.FechaInicioPeriodo).First();

                    var porVencer = periodosSaldo
                        .Where(s => s.DiasPendientes - s.DiasAjustadosArrastre > 0)
                        .OrderBy(s => s.FechaLimiteDisfrute)
                        .FirstOrDefault();

                    saldos.Add(new SaldoVacacionesResponse
                    {
                        IdSaldo = periodoActual.IdSaldo,
                        IdUsuario = periodoActual.IdUsuario,
                        IdEmpresa = periodoActual.IdEmpresa,
                        FechaInicioPeriodo = periodoActual.FechaInicioPeriodo,
                        FechaFinPeriodo = periodoActual.FechaFinPeriodo,
                        FechaLimiteDisfrute = periodoActual.FechaLimiteDisfrute,
                        NumeroPeriodo = periodoActual.NumeroPeriodo,
                        DiasGenerados = periodoActual.DiasGenerados,
                        DiasVencidos = periodoActual.DiasVencidos,
                        DiasCompensados = periodoActual.DiasCompensados,
                        DiasAjustados = periodoActual.DiasAjustados,
                        DiasAjustadosArrastre = periodoActual.DiasAjustadosArrastre,
                        DiasTomados = periodoActual.DiasTomados,
                        DiasPendientes = periodoActual.DiasPendientes,
                        DiasPendientesTotal = periodosSaldo.Sum(s => s.DiasPendientes),
                        DiasTomadosTotal = periodosSaldo.Sum(s => s.DiasTomados),
                        DiasCompensadosTotal = periodosSaldo.Sum(s => s.DiasCompensados),
                        DiasAjustadosTotal = periodosSaldo.Sum(s => s.DiasAjustados),
                        DiasAjustadosArrastreTotal = periodosSaldo.Sum(s => s.DiasAjustadosArrastre),
                        PeriodosIncluidos = periodosSaldo.Count,
                        DiasPorVencer = porVencer is null
                            ? 0
                            : porVencer.DiasPendientes - porVencer.DiasAjustadosArrastre,
                        FechaLimiteVencimiento = porVencer?.FechaLimiteDisfrute,
                        Activo = true
                    });
                }

                foreach (var saldo in saldos)
                {
                    saldo.Periodo = VacacionesPeriodoHelper.EtiquetaPeriodo(saldo.FechaInicioPeriodo, saldo.FechaFinPeriodo);
                }

                return new MisLimitesResponse
                {
                    PeriodoActual = periodoEtiqueta,
                    PeriodoInicio = periodoInicio,
                    PeriodoFin = periodoFin,
                    LimitesPorTipo = limites,
                    SaldosVacaciones = saldos,
                    ReglasDescuento = reglasDescuentoTexto
                };
            }
            catch (Exception ex)
            {
                EnrichWideEvent("ObtenerLimitesSolicitudes", exception: ex);
                return CommonErrors.DatabaseError("obtener los límites de solicitudes");
            }
        }
        public async Task<ErrorOr<IEnumerable<CalendarioGlobalEvento>>> ObtenerCalendarioAsync(
            CalendarioGlobalRequest request, int idUsuarioActual)
        {
            try
            {
                var query = _repository.GetQueryableConDetalles()
                    .Where(s => s.IdUsuarioSolicitante == idUsuarioActual || (s.IdUsuarioSolicitante == null && s.IdUsuarioCreador == idUsuarioActual));

                if (request.Estados != null && request.Estados.Any())
                    query = query.Where(s => s.Estado != null && request.Estados.Contains(s.Estado.Codigo!));

                if (request.IdEmpresa.HasValue)
                    query = query.Where(s => s.IdEmpresa == request.IdEmpresa.Value);
                if (request.IdSucursal.HasValue)
                    query = query.Where(s => s.IdSucursal == request.IdSucursal.Value);
                if (request.IdArea.HasValue)
                    query = query.Where(s => s.IdArea == request.IdArea.Value);
                if (request.IdTipoSolicitud.HasValue)
                    query = query.Where(s => s.IdTipoSolicitud == request.IdTipoSolicitud.Value);

                var solicitudes = await query.ToListAsync();

                var userIds = solicitudes
                    .Select(s => s.IdUsuarioSolicitante ?? s.IdUsuarioCreador)
                    .Distinct()
                    .ToList();
                var usuarios = await _asokamContext.Usuarios.AsNoTracking()
                    .Where(u => userIds.Contains(u.IdUsuario))
                    .ToDictionaryAsync(
                        u => u.IdUsuario,
                        u => u.NombreCompleto ?? u.SamAccountName ?? $"Usuario {u.IdUsuario}");

                var eventos = new List<CalendarioGlobalEvento>();
                var agruparPor = request.AgruparPor?.ToLowerInvariant();

                foreach (var s in solicitudes)
                {
                    var fechas = ExpandirFechasEnMes(s, request.Anio, request.Mes);
                    var idSolicitanteCal = s.IdUsuarioSolicitante ?? s.IdUsuarioCreador;
                    var solicitante = usuarios.TryGetValue(idSolicitanteCal, out var nombre) ? nombre : null;

                    foreach (var fecha in fechas)
                    {
                        var (grupoClave, grupoNombre) = agruparPor switch
                        {
                            "empresa" => (s.IdEmpresa.ToString(), s.Empresa?.NombreNormalizado ?? s.Empresa?.Nombre),
                            "sucursal" => (s.IdSucursal.ToString(), s.Sucursal?.NombreNormalizado ?? s.Sucursal?.Nombre),
                            "area" => (s.IdArea.ToString(), s.Area?.NombreNormalizado ?? s.Area?.Nombre),
                            "tipo" => (s.IdTipoSolicitud.ToString(), s.TipoSolicitud?.Nombre),
                            "usuario" => (idSolicitanteCal.ToString(), solicitante),
                            _ => (null, null)
                        };

                        eventos.Add(new CalendarioGlobalEvento
                        {
                            IdSolicitud = s.IdSolicitud,
                            Folio = s.Folio,
                            Fecha = fecha,
                            IdTipoSolicitud = s.IdTipoSolicitud,
                            Tipo = s.TipoSolicitud?.Nombre ?? "",
                            Categoria = ((int)(s.TipoSolicitud?.Categoria ?? CategoriaSolicitud.Permiso)).ToString(),
                            Estado = s.Estado?.Codigo ?? "",
                            EstadoColor = s.Estado?.ColorHex,
                            IdEmpresa = s.IdEmpresa,
                            EmpresaNombre = s.Empresa?.NombreNormalizado ?? s.Empresa?.Nombre,
                            IdSucursal = s.IdSucursal,
                            SucursalNombre = s.Sucursal?.NombreNormalizado ?? s.Sucursal?.Nombre,
                            IdArea = s.IdArea,
                            AreaNombre = s.Area?.NombreNormalizado ?? s.Area?.Nombre,
                            IdUsuarioCreador = s.IdUsuarioCreador,
                            IdUsuarioSolicitante = s.IdUsuarioSolicitante,
                            SolicitanteNombre = solicitante,
                            GrupoClave = grupoClave,
                            GrupoNombre = grupoNombre
                        });
                    }
                }

                var resultado = eventos
                    .OrderBy(e => e.Fecha)
                    .ThenBy(e => e.GrupoNombre)
                    .ThenBy(e => e.Folio)
                    .ToList();

                EnrichWideEvent("ObtenerCalendario", count: resultado.Count);
                return resultado;
            }
            catch (Exception ex)
            {
                EnrichWideEvent("ObtenerCalendario", exception: ex);
                return CommonErrors.DatabaseError("obtener el calendario de solicitudes");
            }
        }

        public async Task<ErrorOr<AutorizacionesIncidenciasResponse>> ObtenerAutorizacionesIncidenciasAsync(
            int idUsuario, int anio, int mes)
        {
            try
            {
                var respuesta = new AutorizacionesIncidenciasResponse { Anio = anio, Mes = mes };

                var miNomina = await _empleadoRepository.ResolverNominaPorUsuarioAsync(idUsuario);
                if (!miNomina.HasValue)
                    return respuesta;

                var nominasSubordinados = await _empleadoRepository.ObtenerNominasSubordinadosAsync(miNomina.Value)
                    ?? new List<long>();
                if (nominasSubordinados.Count == 0)
                    return respuesta;

                var idsSubordinados = (await _empleadoRepository.ResolverIdsUsuarioPorNominasAsync(nominasSubordinados))
                    .Values
                    .Distinct()
                    .ToList();
                if (idsSubordinados.Count == 0)
                    return respuesta;

                var desde = new DateTime(anio, mes, 1);
                var hasta = desde.AddMonths(1);

                var solicitudes = await _context.SolicitudesPersonal.AsNoTracking()
                    .Where(s => idsSubordinados.Contains(s.IdUsuarioSolicitante ?? s.IdUsuarioCreador)
                                && s.FechaInicio != null
                                && s.FechaInicio >= desde
                                && s.FechaInicio < hasta
                                && s.Estado != null
                                && s.Estado.Codigo != "CANCELADA"
                                && s.Estado.Codigo != "RECHAZADA")
                    .Select(s => new
                    {
                        s.IdSolicitud,
                        s.Folio,
                        IdUsuarioSolicitante = s.IdUsuarioSolicitante ?? s.IdUsuarioCreador,
                        s.FechaInicio,
                        s.Motivo,
                        TipoSolicitud = s.TipoSolicitud != null ? s.TipoSolicitud.Nombre : string.Empty,
                        EstadoNombre = s.Estado != null ? s.Estado.Nombre : null
                    })
                    .OrderByDescending(s => s.FechaInicio)
                    .ThenBy(s => s.Folio)
                    .ToListAsync();

                if (solicitudes.Count == 0)
                    return respuesta;

                var idsSolicitudes = solicitudes.Select(s => s.IdSolicitud).ToList();
                var misFirmas = await (
                    from b in _context.WorkflowBitacoras.AsNoTracking()
                    join a in _context.WorkflowAcciones.AsNoTracking() on b.IdAccion equals a.IdAccion
                    join ta in _context.WorkflowTiposAccion.AsNoTracking() on a.IdTipoAccion equals ta.IdTipoAccion
                    where b.TipoEntidad == CodigoProceso.SOLICITUD_PERSONAL
                          && b.IdUsuario == idUsuario
                          && ta.Codigo == "AUTORIZAR"
                          && idsSolicitudes.Contains(b.IdEntidad)
                          && !(b.DatosSnapshot ?? string.Empty).Contains("\"omisionAutomatica\":true")
                    select new { b.IdEntidad, b.FechaEvento }).ToListAsync();

                var firmaPorSolicitud = misFirmas
                    .GroupBy(f => f.IdEntidad)
                    .ToDictionary(g => g.Key, g => (DateTime?)g.Max(f => f.FechaEvento));

                var idsSolicitantes = solicitudes.Select(s => s.IdUsuarioSolicitante).Distinct().ToList();
                var nombres = await _asokamContext.Usuarios.AsNoTracking()
                    .Where(u => idsSolicitantes.Contains(u.IdUsuario))
                    .ToDictionaryAsync(
                        u => u.IdUsuario,
                        u => u.NombreCompleto ?? u.SamAccountName ?? $"Usuario {u.IdUsuario}");

                string NombreEmpleado(int id) =>
                    nombres.TryGetValue(id, out var nombre) ? nombre : $"Usuario {id}";

                var detalle = solicitudes
                    .Select(s => new AutorizacionIncidenciaDetalle
                    {
                        IdSolicitud = s.IdSolicitud,
                        Folio = s.Folio,
                        IdUsuarioSolicitante = s.IdUsuarioSolicitante,
                        EmpleadoNombre = NombreEmpleado(s.IdUsuarioSolicitante),
                        TipoSolicitud = s.TipoSolicitud,
                        Motivo = s.Motivo,
                        FechaIncidencia = s.FechaInicio,
                        FechaAutorizacion = firmaPorSolicitud.TryGetValue(s.IdSolicitud, out var firma) ? firma : null,
                        EstadoNombre = s.EstadoNombre
                    })
                    .ToList();

                var porEmpleado = detalle
                    .GroupBy(d => new { d.IdUsuarioSolicitante, d.EmpleadoNombre })
                    .Select(g => new AutorizacionIncidenciaPorEmpleado
                    {
                        IdUsuario = g.Key.IdUsuarioSolicitante,
                        Nombre = g.Key.EmpleadoNombre,
                        Total = g.Count()
                    })
                    .OrderByDescending(x => x.Total)
                    .ThenBy(x => x.Nombre)
                    .ToList();

                EnrichWideEvent("ObtenerAutorizacionesIncidencias", count: detalle.Count);
                respuesta.Total = detalle.Count;
                respuesta.PorEmpleado = porEmpleado;
                respuesta.Detalle = detalle;
                return respuesta;
            }
            catch (Exception ex)
            {
                EnrichWideEvent("ObtenerAutorizacionesIncidencias", exception: ex);
                return CommonErrors.DatabaseError("obtener las autorizaciones de solicitudes");
            }
        }

        private static List<DateTime> ExpandirFechasEnMes(SolicitudPersonal s, int anio, int mes)
        {
            var inicioMes = new DateTime(anio, mes, 1);
            var finMes = inicioMes.AddMonths(1).AddDays(-1);

            if (s.Detalle != null && s.Detalle.Any())
            {
                return s.Detalle
                    .Where(d => d.Fecha.Year == anio && d.Fecha.Month == mes)
                    .Select(d => d.Fecha.Date)
                    .Distinct()
                    .ToList();
            }

            if (s.FechaInicio.HasValue && s.FechaFin.HasValue)
            {
                var inicio = s.FechaInicio.Value.Date > inicioMes.Date
                    ? s.FechaInicio.Value.Date
                    : inicioMes.Date;
                var fin = s.FechaFin.Value.Date < finMes.Date
                    ? s.FechaFin.Value.Date
                    : finMes.Date;

                var fechas = new List<DateTime>();
                var current = inicio;
                while (current <= fin)
                {
                    fechas.Add(current);
                    current = current.AddDays(1);
                }
                return fechas;
            }

            if (s.FechaInicio.HasValue
                && s.FechaInicio.Value.Year == anio
                && s.FechaInicio.Value.Month == mes)
            {
                return new List<DateTime> { s.FechaInicio.Value.Date };
            }

            return new List<DateTime>();
        }
    }
}
