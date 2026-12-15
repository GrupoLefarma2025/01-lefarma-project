using ErrorOr;
using Lefarma.API.Domain.Entities.Asistencias;
using Lefarma.API.Domain.Entities.Operaciones;
using Lefarma.API.Domain.Entities.Config;
using Lefarma.API.Domain.Interfaces.Operaciones;
using Lefarma.API.Domain.Interfaces.Config;
using Lefarma.API.Features.OrdenesCompra.Captura.DTOs;
using Lefarma.API.Features.OrdenesCompra.Visibilidad;
using Lefarma.API.Features.Profile;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Shared.Constants;
using Lefarma.API.Shared.Errors;
using Lefarma.API.Shared.Extensions;
using Lefarma.API.Shared.Logging;
using Lefarma.API.Shared.Services;
using Lefarma.API.Services.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using System.Collections.Generic;
using System.Linq;

namespace Lefarma.API.Features.OrdenesCompra.Captura
{
    public class OrdenCompraService : BaseService, IOrdenCompraService
    {
        private readonly IOrdenCompraRepository _repo;
        private readonly IWorkflowRepository _workflowRepo;
        private readonly IWorkflowResolver _workflowResolver;
        private readonly ApplicationDbContext _context;
        private readonly AsokamDbContext _asokamContext;
        private readonly AsistenciasDbContext _asistenciasContext;
        private readonly ILogger<OrdenCompraService> _logger;
        private readonly IProfileService _profileService;
        private readonly UserPermissionService _permissionService;
        private readonly IOrdenCompraVisibilidadService _visibilidad;
        protected override string EntityName => "OrdenCompra";

        internal record UsuarioInfo(string Nombre, string? Puesto, string? Correo = null, string? Departamento = null);

        public OrdenCompraService(
            IOrdenCompraRepository repo,
            IWorkflowRepository workflowRepo,
            IWorkflowResolver workflowResolver,
            ApplicationDbContext context,
            AsokamDbContext asokamContext,
            AsistenciasDbContext asistenciasContext,
            IProfileService profileService,
            UserPermissionService permissionService,
            IOrdenCompraVisibilidadService visibilidad,
            IWideEventAccessor wideEventAccessor,
            ILogger<OrdenCompraService> logger)
            : base(wideEventAccessor)
        {
            _repo = repo;
            _workflowRepo = workflowRepo;
            _workflowResolver = workflowResolver;
            _context = context;
            _asokamContext = asokamContext;
            _asistenciasContext = asistenciasContext;
            _logger = logger;
            _profileService = profileService;
            _permissionService = permissionService;
            _visibilidad = visibilidad;
        }

        public async Task<ErrorOr<IEnumerable<OrdenCompraResponse>>> GetAllAsync(OrdenCompraRequest query, int idUsuario, AlcanceOrdenCompra alcance, CancellationToken ct = default)
        {
            try
            {
                var q = _repo.GetQueryable().Include(o => o.Partidas).Include(o => o.Proveedor).Include(o => o.CentroCosto).Include(o => o.CuentaContable).Include(o => o.Empresa).Include(o => o.Sucursal).Include(o => o.Area).Include(o => o.TipoGasto).Include(o => o.Estado).AsQueryable();

                q = _visibilidad.Aplicar(q, alcance);
                q = await AplicarFiltrosComunesAsync(q, query, ct);
                q = AplicarGrupoEstados(q, query.GrupoEstados);

                q = AplicarOrdenamiento(q, query);

                if (query.Max.HasValue && query.Max.Value > 0)
                    q = q.Take(query.Max.Value);

                var items = await q.ToListAsync(ct);
                var response = await ConstruirRespuestasAsync(items, ct);

                EnrichWideEvent("GetAll", count: response.Count);
                return response;
            }
            catch (Exception ex)
            {
                EnrichWideEvent("GetAll", exception: ex);
                return CommonErrors.DatabaseError("obtener las ├│rdenes de compra");
            }
        }

        public async Task<ErrorOr<OrdenCompraBandejaResponse>> GetBandejaAsync(OrdenCompraRequest query, AlcanceOrdenCompra alcance, CancellationToken ct = default)
        {
            try
            {
                var q = _visibilidad.Aplicar(_repo.GetQueryable(), alcance);
                q = await AplicarFiltrosComunesAsync(q, query, ct);
                q = AplicarGrupoEstados(q, query.GrupoEstados);
                q = AplicarBusqueda(q, query.Buscar);

                var page = Math.Max(1, query.Page);
                var pageSize = Math.Clamp(query.PageSize, 1, 100);

                var totalCount = await q.CountAsync(ct);
                var resumen = await CalcularResumenAsync(q, ct);

                var items = await AplicarOrdenamiento(q, query)
                    .ThenByDescending(o => o.IdOrden)
                    .Include(o => o.Partidas)
                    .Include(o => o.Proveedor)
                    .Include(o => o.CentroCosto)
                    .Include(o => o.CuentaContable)
                    .Include(o => o.Empresa)
                    .Include(o => o.Sucursal)
                    .Include(o => o.Area)
                    .Include(o => o.TipoGasto)
                    .Include(o => o.Estado)
                    .Skip((page - 1) * pageSize)
                    .Take(pageSize)
                    .ToListAsync(ct);

                var respuestas = await ConstruirRespuestasAsync(items, ct);

                EnrichWideEvent("GetBandeja", additionalContext: new Dictionary<string, object>
                {
                    ["page"] = page,
                    ["pageSize"] = pageSize,
                    ["totalCount"] = totalCount
                });

                return new OrdenCompraBandejaResponse
                {
                    Items = respuestas,
                    TotalCount = totalCount,
                    Page = page,
                    PageSize = pageSize,
                    Resumen = resumen
                };
            }
            catch (Exception ex)
            {
                EnrichWideEvent("GetBandeja", exception: ex);
                return CommonErrors.DatabaseError("obtener la bandeja de ├│rdenes de compra");
            }
        }

        public async Task<ErrorOr<IEnumerable<OrdenCompraCreadorResponse>>> GetCreadoresAsync(AlcanceOrdenCompra alcance, CancellationToken ct = default)
        {
            try
            {
                var ids = await _visibilidad.Aplicar(_repo.GetQueryable(), alcance)
                    .Select(o => o.IdUsuarioCreador)
                    .Distinct()
                    .ToListAsync(ct);

                if (ids.Count == 0)
                    return new List<OrdenCompraCreadorResponse>();

                var usuarios = await _asokamContext.Usuarios.AsNoTracking()
                    .Where(u => ids.Contains(u.IdUsuario))
                    .Select(u => new { u.IdUsuario, Nombre = u.NombreCompleto ?? u.SamAccountName ?? $"Usuario {u.IdUsuario}" })
                    .ToListAsync(ct);

                var response = usuarios
                    .Select(u => new OrdenCompraCreadorResponse { IdUsuario = u.IdUsuario, Nombre = u.Nombre })
                    .OrderBy(u => u.Nombre)
                    .ToList();

                return response;
            }
            catch (Exception ex)
            {
                EnrichWideEvent("GetCreadores", exception: ex);
                return CommonErrors.DatabaseError("obtener los creadores de ├│rdenes de compra");
            }
        }

        public async Task<ErrorOr<IEnumerable<OrdenCompraFlujoResponse>>> GetFlujosAsync(AlcanceOrdenCompra alcance, CancellationToken ct = default)
        {
            try
            {
                var ids = await _visibilidad.Aplicar(_repo.GetQueryable(), alcance)
                    .Where(o => o.IdWorkflow > 0)
                    .Select(o => o.IdWorkflow)
                    .Distinct()
                    .ToListAsync(ct);

                if (ids.Count == 0)
                    return new List<OrdenCompraFlujoResponse>();

                var flujos = await _context.Workflows.AsNoTracking()
                    .Where(w => ids.Contains(w.IdWorkflow))
                    .Select(w => new { w.IdWorkflow, w.Nombre })
                    .ToListAsync(ct);

                return flujos
                    .Select(f => new OrdenCompraFlujoResponse { IdWorkflow = f.IdWorkflow, Nombre = f.Nombre })
                    .OrderBy(f => f.Nombre)
                    .ToList();
            }
            catch (Exception ex)
            {
                EnrichWideEvent("GetFlujos", exception: ex);
                return CommonErrors.DatabaseError("obtener los flujos de ├│rdenes de compra");
            }
        }

        private async Task<List<OrdenCompraResponse>> ConstruirRespuestasAsync(List<OrdenCompra> items, CancellationToken ct)
        {
            var userIds = items.Select(o => o.IdUsuarioCreador).Distinct().ToList();
            var usuariosInfo = await _asokamContext.Usuarios.AsNoTracking()
                .Where(u => userIds.Contains(u.IdUsuario))
                .ToDictionaryAsync(u => u.IdUsuario, u => new UsuarioInfo(u.NombreCompleto ?? u.SamAccountName ?? $"Usuario {u.IdUsuario}", u.Puesto, u.Correo), ct);

            var autorizadores = await ResolverSegundosAutorizadoresAsync(items, usuariosInfo, ct);

            await AsignarPuestosDesdeAsistenciasAsync(usuariosInfo);

            var uomIds = items.SelectMany(o => o.Partidas ?? Enumerable.Empty<OrdenCompraPartida>())
                              .Select(p => p.IdUnidadMedida)
                              .Distinct()
                              .ToList();
            var uomNombres = await _context.UnidadesMedida.AsNoTracking()
                .Where(u => uomIds.Contains(u.IdUnidadMedida))
                .ToDictionaryAsync(u => u.IdUnidadMedida, u => u.Abreviatura ?? u.Nombre, ct);

            var formaPagoIds = items
                .Where(o => !string.IsNullOrEmpty(o.IdsCuentasBancarias))
                .SelectMany(o => DeserializeCuentasYFormasPago(o.IdsCuentasBancarias)?.IdsFormaPago ?? Enumerable.Empty<int>())
                .Distinct()
                .ToList();
            var formasPagoNombres = formaPagoIds.Count > 0
                ? await _context.FormasPago.AsNoTracking()
                    .Where(fp => formaPagoIds.Contains(fp.IdFormaPago))
                    .ToDictionaryAsync(fp => fp.IdFormaPago, fp => fp.NombreNormalizado ?? fp.Nombre, ct)
                : new Dictionary<int, string>();

            var foliosTransporte = items
                .Where(o => o.FolioTransporte.HasValue)
                .Select(o => o.FolioTransporte!.Value)
                .Distinct()
                .ToList();
            var nombresTraslados = foliosTransporte.Count > 0
                ? await _asokamContext.EnviosCab.AsNoTracking()
                    .Where(e => foliosTransporte.Contains(e.CodigoEnvio) && e.NombreTraslado != null)
                    .ToDictionaryAsync(e => e.CodigoEnvio, e => e.NombreTraslado!, ct)
                : new Dictionary<int, string>();

            var workflowsIds = items.Select(o => o.IdWorkflow).Where(id => id > 0).Distinct().ToList();
            var nombresWorkflow = workflowsIds.Count > 0
                ? await _context.Workflows.AsNoTracking()
                    .Where(w => workflowsIds.Contains(w.IdWorkflow))
                    .ToDictionaryAsync(w => w.IdWorkflow, w => w.Nombre, ct)
                : new Dictionary<int, string>();

            var response = items.Select(o => ToResponse(o, usuariosInfo, uomNombres, formasPagoNombres, nombresTraslados, nombresWorkflow)).ToList();
            for (var i = 0; i < items.Count; i++)
            {
                if (!autorizadores.TryGetValue(items[i].IdOrden, out var autorizador)) continue;
                response[i].SegundoAutorizador = autorizador.Nombre;
                if (autorizador.IdUsuario is int idAutorizador && usuariosInfo.TryGetValue(idAutorizador, out var infoAutorizador))
                {
                    response[i].SegundoAutorizadorPuesto = infoAutorizador.Puesto.PuestoVisible();
                    response[i].SegundoAutorizadorArea = infoAutorizador.Departamento;
                }
            }

            return response;
        }

        public async Task<ErrorOr<OrdenCompraConteoResponse>> GetConteoAsync(OrdenCompraRequest query, AlcanceOrdenCompra alcance, CancellationToken ct = default)
        {
            try
            {
                var q = _visibilidad.Aplicar(_repo.GetQueryable(), alcance);
                q = await AplicarFiltrosComunesAsync(q, query, ct);

                var pendientes = await AplicarGrupoEstados(q, OrdenCompraEstados.GrupoPendientes).CountAsync(ct);
                var terminadas = await AplicarGrupoEstados(q, OrdenCompraEstados.GrupoTerminadas).CountAsync(ct);

                EnrichWideEvent("GetConteo", additionalContext: new Dictionary<string, object>
                {
                    ["pendientes"] = pendientes,
                    ["terminadas"] = terminadas
                });
                return new OrdenCompraConteoResponse { Pendientes = pendientes, Terminadas = terminadas };
            }
            catch (Exception ex)
            {
                EnrichWideEvent("GetConteo", exception: ex);
                return CommonErrors.DatabaseError("contar las ├│rdenes de compra");
            }
        }

        private async Task<IQueryable<OrdenCompra>> AplicarFiltrosComunesAsync(IQueryable<OrdenCompra> q, OrdenCompraRequest query, CancellationToken ct)
        {
            q = AplicarFiltrosSimples(q, query);

            if (query.SoloEnvioConcentrado == true)
            {
                var pasosConEnvioConcentrado = await _context.WorkflowAcciones
                    .Where(a => a.Activo && a.EnviaConcentrado)
                    .Select(a => a.IdPasoOrigen)
                    .Distinct()
                    .ToListAsync(ct);

                q = q.Where(o => o.IdPasoActual.HasValue && pasosConEnvioConcentrado.Contains(o.IdPasoActual.Value));
            }

            return q;
        }

        internal static IQueryable<OrdenCompra> AplicarFiltrosSimples(IQueryable<OrdenCompra> q, OrdenCompraRequest query)
        {
            if (query.IdEmpresa.HasValue) q = q.Where(o => o.IdEmpresa == query.IdEmpresa.Value);
            if (query.IdSucursal.HasValue) q = q.Where(o => o.IdSucursal == query.IdSucursal.Value);
            if (query.IdArea.HasValue) q = q.Where(o => o.IdArea == query.IdArea.Value);
            if (query.IdTipoGasto.HasValue) q = q.Where(o => o.IdTipoGasto == query.IdTipoGasto.Value);
            if (query.IdEstado.HasValue) q = q.Where(o => o.IdEstado == query.IdEstado.Value);
            if (query.IdWorkflow.HasValue) q = q.Where(o => o.IdWorkflow == query.IdWorkflow.Value);
            if (query.IdUsuarioCreador.HasValue) q = q.Where(o => o.IdUsuarioCreador == query.IdUsuarioCreador.Value);

            if (query.AnioCreacion.HasValue)
            {
                var anio = Math.Clamp(query.AnioCreacion.Value, 2000, 2100);
                var desde = new DateTime(anio, 1, 1);
                var hasta = desde.AddYears(1);
                q = q.Where(o => o.FechaCreacion >= desde && o.FechaCreacion < hasta);
            }

            if (query.MontoMin.HasValue) q = q.Where(o => o.Total >= query.MontoMin.Value);
            if (query.MontoMax.HasValue) q = q.Where(o => o.Total <= query.MontoMax.Value);

            if (query.SoloVencidas == true)
            {
                var hoy = DateTime.Today;
                q = q.Where(o => o.FechaLimitePago < hoy);
            }

            return q;
        }

        internal static IQueryable<OrdenCompra> AplicarGrupoEstados(IQueryable<OrdenCompra> q, string? grupoEstados)
        {
            return grupoEstados?.Trim().ToLowerInvariant() switch
            {
                OrdenCompraEstados.GrupoPendientes => q.Where(o => o.Estado == null || o.Estado.Codigo == null || !OrdenCompraEstados.Terminados.Contains(o.Estado.Codigo.ToUpper())),
                OrdenCompraEstados.GrupoTerminadas => q.Where(o => o.Estado != null && o.Estado.Codigo != null && OrdenCompraEstados.Terminados.Contains(o.Estado.Codigo.ToUpper())),
                _ => q
            };
        }

        internal static IQueryable<OrdenCompra> AplicarBusqueda(IQueryable<OrdenCompra> q, string? buscar)
        {
            if (string.IsNullOrWhiteSpace(buscar)) return q;

            var term = buscar.Trim();
            return q.Where(o =>
                o.Folio.Contains(term) ||
                (o.Proveedor != null && o.Proveedor.RazonSocial.Contains(term)) ||
                (o.NotasGenerales != null && o.NotasGenerales.Contains(term)) ||
                (o.NotaFormaPago != null && o.NotaFormaPago.Contains(term)));
        }

        private static IOrderedQueryable<OrdenCompra> AplicarOrdenamiento(IQueryable<OrdenCompra> q, OrdenCompraRequest query)
        {
            return query.OrderBy?.ToLower() switch
            {
                "folio" => query.OrderDirection?.ToLower() == "asc" ? q.OrderBy(o => o.Folio) : q.OrderByDescending(o => o.Folio),
                "total" => query.OrderDirection?.ToLower() == "asc" ? q.OrderBy(o => o.Total) : q.OrderByDescending(o => o.Total),
                "fechacreacion" => query.OrderDirection?.ToLower() == "asc" ? q.OrderBy(o => o.FechaCreacion) : q.OrderByDescending(o => o.FechaCreacion),
                _ => q.OrderByDescending(o => o.FechaCreacion)
            };
        }

        internal static async Task<OrdenCompraBandejaResumen> CalcularResumenAsync(IQueryable<OrdenCompra> q, CancellationToken ct = default)
        {
            var hoy = DateTime.Today;
            var enSieteDias = hoy.AddDays(7);

            var filas = await q
                .GroupBy(o => new
                {
                    Codigo = o.Estado != null ? o.Estado.Codigo : null,
                    Vencida = o.FechaLimitePago < hoy,
                    PorVencer = o.FechaLimitePago >= hoy && o.FechaLimitePago <= enSieteDias
                })
                .Select(g => new
                {
                    g.Key.Codigo,
                    g.Key.Vencida,
                    g.Key.PorVencer,
                    Count = g.Count(),
                    Monto = g.Sum(o => o.Total)
                })
                .ToListAsync(ct);

            if (filas.Count == 0) return new OrdenCompraBandejaResumen();

            static bool EsCodigo(string? codigo, string esperado) =>
                string.Equals(codigo?.Trim(), esperado, StringComparison.OrdinalIgnoreCase);

            return new OrdenCompraBandejaResumen
            {
                Total = filas.Sum(f => f.Count),
                MontoTotal = filas.Sum(f => f.Monto),
                Vencidas = filas.Where(f => f.Vencida).Sum(f => f.Count),
                PorVencerSieteDias = filas.Where(f => f.PorVencer).Sum(f => f.Count),
                Pagadas = filas.Where(f => EsCodigo(f.Codigo, "PAGADA")).Sum(f => f.Count),
                Cerradas = filas.Where(f => EsCodigo(f.Codigo, "CERRADA")).Sum(f => f.Count),
                Rechazadas = filas.Where(f => EsCodigo(f.Codigo, "RECHAZADA")).Sum(f => f.Count),
                Canceladas = filas.Where(f => EsCodigo(f.Codigo, "CANCELADA")).Sum(f => f.Count)
            };
        }

        private static WorkflowParticipante? SeleccionarParticipanteSegundoAutorizador(Workflow? workflow)
        {
            if (workflow is null) return null;

            var pasos = workflow.Pasos
                .Where(p => p.Activo && !p.EsInicio)
                .OrderBy(p => p.Orden)
                .ToList();
            if (pasos.Count == 0) return null;

            var pasoObjetivo = pasos.FirstOrDefault(p => p.Participantes.Any(pt => pt.Activo && (pt.IdUsuario != null || pt.IdRol != null)));
            if (pasoObjetivo is null) return null;
            if (!EsPasoAprobacion(pasoObjetivo.NombrePaso)) return null;

            return pasoObjetivo.Participantes
                .Where(p => p.Activo)
                .OrderByDescending(p => p.IdUsuario != null)
                .FirstOrDefault();
        }

        private static bool EsPasoAprobacion(string? nombrePaso) =>
            (nombrePaso ?? string.Empty).Trim().ToLowerInvariant().Contains("aprobaci");

        private async Task<Dictionary<int, SegundoAutorizadorInfo>> ResolverSegundosAutorizadoresAsync(List<OrdenCompra> items, Dictionary<int, UsuarioInfo> usuariosInfo, CancellationToken ct)
        {
            var resultado = new Dictionary<int, SegundoAutorizadorInfo>();
            if (items.Count == 0) return resultado;

            var workflowsIds = items.Select(o => o.IdWorkflow).Where(id => id > 0).Distinct().ToList();
            var workflows = workflowsIds.Count == 0
                ? new Dictionary<int, Workflow>()
                : await _context.Workflows.AsNoTracking()
                    .Include(w => w.Pasos)
                        .ThenInclude(p => p.Participantes)
                    .Where(w => workflowsIds.Contains(w.IdWorkflow))
                    .ToDictionaryAsync(w => w.IdWorkflow, w => w, ct);

            var candidatosPorOrden = new Dictionary<int, WorkflowParticipante>();
            var idsUsuariosDirectos = new HashSet<int>();
            var idsRoles = new HashSet<int>();

            foreach (var o in items)
            {
                var participante = SeleccionarParticipanteSegundoAutorizador(workflows.GetValueOrDefault(o.IdWorkflow));
                if (participante is null) continue;

                candidatosPorOrden[o.IdOrden] = participante;
                if (participante.IdUsuario is int idUsuarioDirecto) idsUsuariosDirectos.Add(idUsuarioDirecto);
                else if (participante.IdRol is int idRol) idsRoles.Add(idRol);
            }

            if (candidatosPorOrden.Count == 0) return resultado;

            var usuarioPorRol = idsRoles.Count == 0
                ? new Dictionary<int, int>()
                : (await _asokamContext.UsuariosRoles.AsNoTracking()
                    .Where(ur => idsRoles.Contains(ur.IdRol) && (ur.FechaExpiracion == null || ur.FechaExpiracion > DateTime.Now))
                    .ToListAsync(ct))
                    .GroupBy(ur => ur.IdRol)
                    .ToDictionary(g => g.Key, g => g.Min(ur => ur.IdUsuario));

            var idsUsuarios = idsUsuariosDirectos.Concat(usuarioPorRol.Values).Distinct().ToList();
            var nombres = idsUsuarios.Count == 0
                ? new Dictionary<int, string?>()
                : await _asokamContext.Usuarios.AsNoTracking()
                    .Where(u => idsUsuarios.Contains(u.IdUsuario))
                    .Select(u => new { u.IdUsuario, Nombre = u.NombreCompleto ?? u.SamAccountName })
                    .ToDictionaryAsync(u => u.IdUsuario, u => (string?)u.Nombre, ct);

            var idsFaltantes = idsUsuarios.Where(id => !usuariosInfo.ContainsKey(id)).ToList();
            if (idsFaltantes.Count > 0)
            {
                var infoFaltantes = await _asokamContext.Usuarios.AsNoTracking()
                    .Where(u => idsFaltantes.Contains(u.IdUsuario))
                    .Select(u => new { u.IdUsuario, Nombre = u.NombreCompleto ?? u.SamAccountName ?? $"Usuario {u.IdUsuario}", u.Puesto, u.Correo })
                    .ToListAsync(ct);

                foreach (var u in infoFaltantes)
                    usuariosInfo[u.IdUsuario] = new UsuarioInfo(u.Nombre, u.Puesto, u.Correo);
            }

            foreach (var o in items)
            {
                if (!candidatosPorOrden.TryGetValue(o.IdOrden, out var participante)) continue;

                if (participante.IdUsuario is int idUsuarioDirecto)
                    resultado[o.IdOrden] = new SegundoAutorizadorInfo(idUsuarioDirecto, nombres.GetValueOrDefault(idUsuarioDirecto));
                else if (participante.IdRol is int idRol && usuarioPorRol.TryGetValue(idRol, out var idUsuarioRol))
                    resultado[o.IdOrden] = new SegundoAutorizadorInfo(idUsuarioRol, nombres.GetValueOrDefault(idUsuarioRol));
                else
                    resultado[o.IdOrden] = new SegundoAutorizadorInfo(null, null);
            }

            return resultado;
        }

        public async Task<ErrorOr<OrdenCompraResponse>> GetByIdAsync(int id)
        {
            try
            {
                var item = await _repo.GetWithPartidasAsync(id);
                if (item is null)
                {
                    EnrichWideEvent("GetById", entityId: id, notFound: true);
                    return CommonErrors.NotFound("OrdenCompra", id.ToString());
                }

                var autorizador = await ResolverSegundoAutorizadorAsync(item);

                var usuariosInfo = new Dictionary<int, UsuarioInfo>();
                var idsInfo = new List<int> { item.IdUsuarioCreador };
                if (autorizador.IdUsuario is int idAutorizadorInfo && idAutorizadorInfo != item.IdUsuarioCreador)
                    idsInfo.Add(idAutorizadorInfo);

                var infos = await _asokamContext.Usuarios.AsNoTracking()
                    .Where(u => idsInfo.Contains(u.IdUsuario))
                    .Select(u => new { u.IdUsuario, Nombre = u.NombreCompleto ?? u.SamAccountName ?? $"Usuario {u.IdUsuario}", u.Puesto, u.Correo })
                    .ToListAsync();

                foreach (var u in infos)
                    usuariosInfo[u.IdUsuario] = new UsuarioInfo(u.Nombre, u.Puesto, u.Correo);

                await AsignarPuestosDesdeAsistenciasAsync(usuariosInfo);

                var uomIds = (item.Partidas ?? Enumerable.Empty<OrdenCompraPartida>()).Select(p => p.IdUnidadMedida).Distinct().ToList();
                var uomNombres = await _context.UnidadesMedida.AsNoTracking()
                    .Where(u => uomIds.Contains(u.IdUnidadMedida))
                    .ToDictionaryAsync(u => u.IdUnidadMedida, u => u.Abreviatura ?? u.Nombre);

                var formaPagoIds = !string.IsNullOrEmpty(item.IdsCuentasBancarias)
                    ? DeserializeCuentasYFormasPago(item.IdsCuentasBancarias)?.IdsFormaPago ?? new List<int>()
                    : new List<int>();
                var formasPagoNombres = formaPagoIds.Count > 0
                    ? await _context.FormasPago.AsNoTracking()
                        .Where(fp => formaPagoIds.Contains(fp.IdFormaPago))
                        .ToDictionaryAsync(fp => fp.IdFormaPago, fp => fp.NombreNormalizado ?? fp.Nombre)
                    : new Dictionary<int, string>();

                var tipoImpuestoIds = (item.Partidas ?? Enumerable.Empty<OrdenCompraPartida>())
                    .Where(p => p.IdTipoImpuesto.HasValue)
                    .Select(p => p.IdTipoImpuesto.Value)
                    .Distinct()
                    .ToList();

                var impuestosDict = tipoImpuestoIds.Count > 0
                    ? await _context.TiposImpuesto.AsNoTracking()
                        .Where(ti => tipoImpuestoIds.Contains(ti.IdTipoImpuesto))
                        .ToDictionaryAsync(ti => ti.IdTipoImpuesto, ti => ti.Tasa)
                    : new Dictionary<int, decimal>();

                foreach (var partida in item.Partidas ?? Enumerable.Empty<OrdenCompraPartida>())
                {
                    if (partida.IdTipoImpuesto.HasValue && impuestosDict.TryGetValue(partida.IdTipoImpuesto.Value, out var tasa))
                    {
                        partida.PorcentajeIva = tasa * 100;
                    }
                }

                var nombresTrasladosById = item.FolioTransporte.HasValue
                    ? await _asokamContext.EnviosCab.AsNoTracking()
                        .Where(e => e.CodigoEnvio == item.FolioTransporte.Value && e.NombreTraslado != null)
                        .ToDictionaryAsync(e => e.CodigoEnvio, e => e.NombreTraslado!)
                    : new Dictionary<int, string>();

                var nombresWorkflow = item.IdWorkflow > 0
                    ? await _context.Workflows.AsNoTracking()
                        .Where(w => w.IdWorkflow == item.IdWorkflow)
                        .ToDictionaryAsync(w => w.IdWorkflow, w => w.Nombre)
                    : new Dictionary<int, string>();

                var response = ToResponse(item, usuariosInfo, uomNombres, formasPagoNombres, nombresTrasladosById, nombresWorkflow);
                await EnriquecerNombresHistorialAsync(response.Historial);
                response.SegundoAutorizador = autorizador.Nombre;
                if (autorizador.IdUsuario is int idAutorizador && usuariosInfo.TryGetValue(idAutorizador, out var infoAutorizador))
                {
                    response.SegundoAutorizadorPuesto = infoAutorizador.Puesto.PuestoVisible();
                    response.SegundoAutorizadorArea = infoAutorizador.Departamento;
                }
                return response;
            }
            catch (Exception ex)
            {
                EnrichWideEvent("GetById", entityId: id, exception: ex);
                return CommonErrors.DatabaseError("obtener la orden de compra");
            }
        }

        internal sealed record SegundoAutorizadorInfo(int? IdUsuario, string? Nombre);

        private async Task<SegundoAutorizadorInfo> ResolverSegundoAutorizadorAsync(OrdenCompra o)
        {
            if (o.IdWorkflow == 0) return new SegundoAutorizadorInfo(null, null);

            var workflow = await _context.Workflows
                .AsNoTracking()
                .Include(w => w.Pasos)
                    .ThenInclude(p => p.Participantes)
                .FirstOrDefaultAsync(w => w.IdWorkflow == o.IdWorkflow);

            var participante = SeleccionarParticipanteSegundoAutorizador(workflow);
            if (participante is null) return new SegundoAutorizadorInfo(null, null);

            if (participante.IdUsuario is int idUsuario)
            {
                var nombre = await _asokamContext.Usuarios.AsNoTracking()
                    .Where(u => u.IdUsuario == idUsuario)
                    .Select(u => u.NombreCompleto ?? u.SamAccountName)
                    .FirstOrDefaultAsync();
                return new SegundoAutorizadorInfo(idUsuario, nombre);
            }

            if (participante.IdRol is int idRol)
            {
                var primerUsuarioRol = await _asokamContext.UsuariosRoles.AsNoTracking()
                    .Where(ur => ur.IdRol == idRol && (ur.FechaExpiracion == null || ur.FechaExpiracion > DateTime.Now))
                    .Select(ur => ur.IdUsuario)
                    .FirstOrDefaultAsync();
                if (primerUsuarioRol > 0)
                {
                    var nombre = await _asokamContext.Usuarios.AsNoTracking()
                        .Where(u => u.IdUsuario == primerUsuarioRol)
                        .Select(u => u.NombreCompleto ?? u.SamAccountName)
                        .FirstOrDefaultAsync();
                    return new SegundoAutorizadorInfo(primerUsuarioRol, nombre);
                }
            }

            return new SegundoAutorizadorInfo(null, null);
        }

        private async Task EnriquecerNombresHistorialAsync(List<HistorialOrdenItemResponse>? historial)
        {
            if (historial == null || historial.Count == 0) return;
            var idsFaltantes = historial
                .Where(h => string.IsNullOrEmpty(h.UsuarioNombre))
                .Select(h => h.IdUsuario)
                .Distinct()
                .ToList();
            if (idsFaltantes.Count == 0) return;

            var nombres = await _asokamContext.Usuarios.AsNoTracking()
                .Where(u => idsFaltantes.Contains(u.IdUsuario))
                .ToDictionaryAsync(u => u.IdUsuario, u => u.NombreCompleto ?? u.SamAccountName ?? $"Usuario {u.IdUsuario}");

            foreach (var h in historial)
                if (string.IsNullOrEmpty(h.UsuarioNombre) && nombres.TryGetValue(h.IdUsuario, out var nombre))
                    h.UsuarioNombre = nombre;
        }

        public async Task<ErrorOr<OrdenCompraResponse>> CreateAsync(CreateOrdenCompraRequest request, int idUsuario, CancellationToken ct = default)
        {
            try
            {
                if (idUsuario <= 0)
                    return CommonErrors.Validation("idUsuario", "El usuario es inv├ílido, posiblemente no est├⌐ autenticado.");

                var firmaValidacion = await ValidarFirmaUsuarioAsync(idUsuario);
                if (firmaValidacion.IsError)
                    return firmaValidacion.Errors;

                var contextoValidacion = await ValidarContextoEmpresaSucursalAsync(
                    idUsuario, request.IdEmpresa, request.IdSucursal, request.IdArea, ct);
                if (contextoValidacion.IsError)
                    return contextoValidacion.Errors;

                var folio = await _repo.GenerarFolioAsync();

                var tipoImpuestoIds = request.Partidas
                    .Where(p => p.IdTipoImpuesto.HasValue)
                    .Select(p => p.IdTipoImpuesto.Value)
                    .Distinct()
                    .ToList();

                var impuestosDict = tipoImpuestoIds.Count > 0
                    ? await _context.TiposImpuesto.AsNoTracking()
                        .Where(ti => tipoImpuestoIds.Contains(ti.IdTipoImpuesto))
                        .ToDictionaryAsync(ti => ti.IdTipoImpuesto, ti => ti.Tasa, ct)
                    : new Dictionary<int, decimal>();

                var partidas = request.Partidas.Select((p, i) => new OrdenCompraPartida
                {
                    NumeroPartida = i + 1,
                    Descripcion = p.Descripcion.Trim(),
                    Cantidad = p.Cantidad,
                    IdUnidadMedida = p.IdUnidadMedida,
                    PrecioUnitario = p.PrecioUnitario,
                    Descuento = p.Descuento,
                IdTipoImpuesto = p.IdTipoImpuesto,
                PorcentajeIva = p.PorcentajeIva,
                    TotalRetenciones = p.TotalRetenciones,
                    OtrosImpuestos = p.OtrosImpuestos,
                    AjusteRedondeo = p.AjusteRedondeo,
                    Deducible = p.Deducible,
                    IdProveedor = p.IdProveedor,
                    IdsCuentasBancarias = p.IdsCuentasBancarias,
                    RequiereFactura = p.RequiereFactura,
                    TipoComprobante = p.TipoComprobante,
                    Total = CalcularTotalPartida(p)
                }).ToList();

                var subtotal = partidas.Sum(p => (p.PrecioUnitario * p.Cantidad) - p.Descuento);

                var totalIva = partidas.Sum(p => ((p.PrecioUnitario * p.Cantidad) - p.Descuento) * (p.PorcentajeIva / 100m));
                var totalRetenciones = partidas.Sum(p => p.TotalRetenciones);
                var totalOtrosImpuestos = partidas.Sum(p => p.OtrosImpuestos);

                var total = subtotal + totalIva - totalRetenciones + totalOtrosImpuestos + partidas.Sum(p => p.AjusteRedondeo ?? 0m);

                var workflow = await _workflowResolver.ResolveWorkflowIdAsync(
                    CodigoProceso.ORDEN_COMPRA,
                    new Dictionary<string, int?>
                    {
                        ["USUARIO"] = idUsuario,
                        ["EMPRESA"] = request.IdEmpresa,
                        ["SUCURSAL"] = request.IdSucursal,
                        ["AREA"] = request.IdArea,
                        ["TIPO_GASTO"] = request.IdTipoGasto,
                        ["PROVEEDOR"] = request.IdProveedor
                    });

                if (workflow is null)
                    return CommonErrors.Conflict("Workflow", $"No existe un workflow activo para 'ORDEN_COMPRA'.");

                var validacionTransporte = await ValidarFolioTransporteAsync(request, null, ct);
                if (validacionTransporte.IsError)
                    return validacionTransporte.Errors;

                var pasoInicio = workflow.Pasos?.FirstOrDefault(p => p.EsInicio);
                if (pasoInicio is null)
                    return CommonErrors.Conflict("Workflow", "El workflow no tiene un paso inicial configurado.");

                var accionInicial = pasoInicio.AccionesOrigen?.OrderBy(a => a.IdAccion).FirstOrDefault();

                if (accionInicial is null)
                    return CommonErrors.Conflict("Workflow", "El paso inicial no tiene acciones configuradas para registrar bit├ícora.");

                var orden = new OrdenCompra
                {
                    Folio = folio,
                    IdEmpresa = request.IdEmpresa,
                    IdSucursal = request.IdSucursal,
                    IdArea = request.IdArea,
                    IdTipoGasto = request.IdTipoGasto,
                    IdUsuarioCreador = idUsuario,
                    IdEstado = 1, 
                    IdWorkflow = workflow.IdWorkflow,
                    IdPasoActual = pasoInicio?.IdPaso,
                    IdProveedor = request.IdProveedor,
                    IdsCuentasBancarias = SerializeCuentasYFormasPago(null, request.IdsCuentasBancarias, request.IdsFormaPago, request.NumeroMensualidades),
                    SinDatosFiscales = request.SinDatosFiscales,
                    RequierePagoAnticipado = request.RequierePagoAnticipado,
                    NotaFormaPago = request.NotaFormaPago,
                    NotasGenerales = request.NotasGenerales,
                    FacturarA = request.FacturarA,
                    DomicilioEntrega = request.DomicilioEntrega,
                    IdMoneda = request.IdMoneda,
                    TipoCambioAplicado = request.TipoCambioAplicado > 0 ? request.TipoCambioAplicado : 1m,
                    FolioTransporte = request.FolioTransporte,
                    FechaLimitePago = request.FechaLimitePago,
                    FechaCreacion = DateTime.Now,
                    Subtotal = subtotal,
                    TotalIva = totalIva,
                    TotalRetenciones = totalRetenciones,
                    TotalOtrosImpuestos = totalOtrosImpuestos,
                    Total = total,
                    Partidas = partidas
                };

                var result = await _repo.AddAsync(orden);

                var snapshot = new Dictionary<string, object?>
                {
                    ["idWorkflow"] = workflow.IdWorkflow,
                    ["idPasoAnterior"] = null,
                    ["idPasoNuevo"] = result.IdPasoActual,
                    ["idEstadoNuevo"] = result.IdEstado,
                    ["datosAdicionales"] = null
                };

                _context.WorkflowBitacoras.Add(new WorkflowBitacora
                {
                    TipoEntidad = CodigoProceso.ORDEN_COMPRA,
                    IdEntidad = result.IdOrden,
                    IdOrden = result.IdOrden,
                    IdWorkflow = workflow.IdWorkflow,
                    IdPaso = pasoInicio.IdPaso,
                    IdAccion = accionInicial.IdAccion,
                    IdUsuario = idUsuario,
                    Comentario = "Orden de compra creada",
                    DatosSnapshot = System.Text.Json.JsonSerializer.Serialize(snapshot),
                    FechaEvento = result.FechaCreacion
                });

                await _context.SaveChangesAsync(ct);

                EnrichWideEvent("Create",entityId: result.IdOrden, nombre: result.Folio,
                    additionalContext: new Dictionary<string, object> { ["total"] = result.Total });

                var nombresTrasladosCreate = result.FolioTransporte.HasValue
                    ? await _asokamContext.EnviosCab.AsNoTracking()
                        .Where(e => e.CodigoEnvio == result.FolioTransporte.Value && e.NombreTraslado != null)
                        .ToDictionaryAsync(e => e.CodigoEnvio, e => e.NombreTraslado!, ct)
                    : new Dictionary<int, string>();

                return ToResponse(result, nombresTraslados: nombresTrasladosCreate);
            }
            catch (DbUpdateException ex)
            {
                EnrichWideEvent("Create", exception: ex);
                return CommonErrors.DatabaseError("guardar la orden de compra");
            }
            catch (Exception ex)
            {
                EnrichWideEvent("Create", exception: ex);
                return CommonErrors.InternalServerError("Error inesperado al crear la orden de compra.");
            }
        }

        public async Task<ErrorOr<bool>> DeleteAsync(int id)
        {
            try
            {
                var orden = await _repo.GetByIdAsync(id);
                if (orden is null)
                {
                    EnrichWideEvent("Delete", entityId: id, notFound: true);
                    return CommonErrors.NotFound("OrdenCompra", id.ToString());
                }

                if (orden.Estado?.IdEstado != 1) 
                    return CommonErrors.Conflict("OrdenCompra", "Solo se pueden eliminar ├│rdenes en estado Creada.");

                var eliminado = await _repo.DeleteAsync(orden);
                if (!eliminado)
                {
                    EnrichWideEvent("Delete", entityId: id, deleteFailed: true);
                    return CommonErrors.DeleteFailed("OrdenCompra");
                }

                EnrichWideEvent("Delete", entityId: id, nombre: orden.Folio);
                return true;
            }
            catch (Exception ex)
            {
                EnrichWideEvent("Delete", entityId: id, exception: ex);
                return CommonErrors.DatabaseError("eliminar la orden de compra");
            }
        }

        public async Task<ErrorOr<OrdenCompraResponse>> UpdateAsync(int id, CreateOrdenCompraRequest request, int idUsuario, CancellationToken ct = default)
        {
            try
            {
                if (idUsuario <= 0)
                    return CommonErrors.Validation("idUsuario", "El usuario es inv├ílido, posiblemente no est├⌐ autenticado.");

                var firmaValidacion = await ValidarFirmaUsuarioAsync(idUsuario);
                if (firmaValidacion.IsError)
                    return firmaValidacion.Errors;

                var contextoValidacion = await ValidarContextoEmpresaSucursalAsync(
                    idUsuario, request.IdEmpresa, request.IdSucursal, request.IdArea, ct);
                if (contextoValidacion.IsError)
                    return contextoValidacion.Errors;

                var orden = await _repo.GetWithPartidasAsync(id);
                if (orden == null)
                    return CommonErrors.NotFound("OrdenCompra", id.ToString());

                if (orden.IdUsuarioCreador != idUsuario) 
                    return CommonErrors.Conflict("OrdenCompra", "Solo el creador de la orden puede modificarla.");

                if (orden.Estado?.IdEstado != 1) 
                    return CommonErrors.Conflict("OrdenCompra", "Solo se pueden editar ├│rdenes en estado Creada.");

                var validacionTransporteUpdate = await ValidarFolioTransporteAsync(request, orden.IdOrden, ct);
                if (validacionTransporteUpdate.IsError)
                    return validacionTransporteUpdate.Errors;

                orden.IdEmpresa = request.IdEmpresa;
                orden.IdSucursal = request.IdSucursal;
                orden.IdArea = request.IdArea;
                orden.IdTipoGasto = request.IdTipoGasto;
                orden.FechaLimitePago = request.FechaLimitePago;
                orden.IdProveedor = request.IdProveedor;
                orden.IdsCuentasBancarias = SerializeCuentasYFormasPago(orden.IdsCuentasBancarias, request.IdsCuentasBancarias, request.IdsFormaPago, request.NumeroMensualidades);
                orden.SinDatosFiscales = request.SinDatosFiscales;
                orden.RequierePagoAnticipado = request.RequierePagoAnticipado;
                orden.NotaFormaPago = request.NotaFormaPago;
                orden.NotasGenerales = request.NotasGenerales;
                orden.FacturarA = request.FacturarA;
                orden.DomicilioEntrega = request.DomicilioEntrega;
                orden.IdMoneda = request.IdMoneda;
                orden.TipoCambioAplicado = request.TipoCambioAplicado > 0 ? request.TipoCambioAplicado : 1m;
                orden.FolioTransporte = request.FolioTransporte;

                var tipoImpuestoIdsUpdate = request.Partidas
                    .Where(p => p.IdTipoImpuesto.HasValue)
                    .Select(p => p.IdTipoImpuesto.Value)
                    .Distinct()
                    .ToList();

                var impuestosDictUpdate = tipoImpuestoIdsUpdate.Count > 0
                    ? await _context.TiposImpuesto.AsNoTracking()
                        .Where(ti => tipoImpuestoIdsUpdate.Contains(ti.IdTipoImpuesto))
                        .ToDictionaryAsync(ti => ti.IdTipoImpuesto, ti => ti.Tasa, ct)
                    : new Dictionary<int, decimal>();

                var existentes = (orden.Partidas ?? new List<OrdenCompraPartida>())
                    .OrderBy(p => p.NumeroPartida)
                    .ToList();
                var existentesPorId = existentes.ToDictionary(p => p.IdPartida);

                var idsEnRequest = request.Partidas
                    .Where(p => p.IdPartida.HasValue && p.IdPartida.Value > 0)
                    .Select(p => p.IdPartida!.Value)
                    .ToHashSet();

                var aEliminar = existentes.Where(p => !idsEnRequest.Contains(p.IdPartida)).ToList();

                if (aEliminar.Any())
                {
                    var idsAEliminar = aEliminar.Select(p => p.IdPartida).ToList();
                    var conComprobante = await _context.ComprobantesPartidas.AsNoTracking()
                        .Where(cp => idsAEliminar.Contains(cp.IdPartida) && cp.Activo)
                        .Select(cp => cp.IdPartida)
                        .Distinct()
                        .ToListAsync(ct);

                    if (conComprobante.Count > 0)
                    {
                        var bloqueadas = aEliminar
                            .Where(p => conComprobante.Contains(p.IdPartida))
                            .Select(p => $"#{p.NumeroPartida}")
                            .ToList();
                        return CommonErrors.Conflict("OrdenCompra",
                            $"No se pueden eliminar las partidas {string.Join(", ", bloqueadas)} porque tienen comprobantes asociados.");
                    }

                    _context.OrdenesCompraPartidas.RemoveRange(aEliminar);
                }

                var siguienteNumero = existentes.Any() ? existentes.Max(p => p.NumeroPartida) : 0;

                var sobrevivientes = new List<OrdenCompraPartida>();
                foreach (var p in request.Partidas)
                {
                    OrdenCompraPartida partida =
                        (p.IdPartida.HasValue && p.IdPartida.Value > 0 && existentesPorId.TryGetValue(p.IdPartida.Value, out var existente))
                            ? existente
                            : new OrdenCompraPartida { IdOrden = orden.IdOrden, NumeroPartida = ++siguienteNumero };

                    if (partida.IdPartida == 0)
                    {
                        orden.Partidas ??= new List<OrdenCompraPartida>();
                        orden.Partidas.Add(partida);
                    }

                    partida.Descripcion = p.Descripcion.Trim();
                    partida.Cantidad = p.Cantidad;
                    partida.IdUnidadMedida = p.IdUnidadMedida;
                    partida.PrecioUnitario = p.PrecioUnitario;
                    partida.Descuento = p.Descuento;
                    partida.IdTipoImpuesto = p.IdTipoImpuesto;
                    partida.PorcentajeIva = p.IdTipoImpuesto.HasValue && impuestosDictUpdate.TryGetValue(p.IdTipoImpuesto.Value, out var tasaActualizar) ? tasaActualizar * 100 : p.PorcentajeIva;
                    partida.TotalRetenciones = p.TotalRetenciones;
                    partida.OtrosImpuestos = p.OtrosImpuestos;
                    partida.AjusteRedondeo = p.AjusteRedondeo;
                    partida.Deducible = p.Deducible;
                    partida.IdProveedor = p.IdProveedor;
                    partida.IdsCuentasBancarias = p.IdsCuentasBancarias;
                    partida.RequiereFactura = p.RequiereFactura;
                    partida.TipoComprobante = p.TipoComprobante;
                    partida.Total = CalcularTotalPartida(p);

                    sobrevivientes.Add(partida);
                }

                var subtotal = sobrevivientes.Sum(p => (p.PrecioUnitario * p.Cantidad) - p.Descuento);
                var totalIva = sobrevivientes.Sum(p => ((p.PrecioUnitario * p.Cantidad) - p.Descuento) * (p.PorcentajeIva / 100m));
                var totalRetenciones = sobrevivientes.Sum(p => p.TotalRetenciones);
                var totalOtrosImpuestos = sobrevivientes.Sum(p => p.OtrosImpuestos);
                var total = subtotal + totalIva - totalRetenciones + totalOtrosImpuestos + sobrevivientes.Sum(p => p.AjusteRedondeo ?? 0m);

orden.Subtotal = subtotal;
                orden.TotalIva = totalIva;
                orden.TotalRetenciones = totalRetenciones;
                orden.TotalOtrosImpuestos = totalOtrosImpuestos;
                orden.Total = total;

                await _context.SaveChangesAsync(ct);

                EnrichWideEvent("Update",entityId: orden.IdOrden, nombre: orden.Folio);
                var nombresTrasladosUpdate = orden.FolioTransporte.HasValue
                    ? await _asokamContext.EnviosCab.AsNoTracking()
                        .Where(e => e.CodigoEnvio == orden.FolioTransporte.Value && e.NombreTraslado != null)
                        .ToDictionaryAsync(e => e.CodigoEnvio, e => e.NombreTraslado!, ct)
                    : new Dictionary<int, string>();
                return ToResponse(orden, nombresTraslados: nombresTrasladosUpdate);
            }
            catch (DbUpdateException ex)
            {
                EnrichWideEvent("Update", exception: ex);
                return CommonErrors.DatabaseError("actualizar la orden de compra");
            }
            catch (Exception ex)
            {
                EnrichWideEvent("Update", exception: ex);
                return CommonErrors.InternalServerError("Error inesperado al actualizar la orden de compra.");
            }
        }

        private async Task<ErrorOr<Success>> ValidarContextoEmpresaSucursalAsync(
            int idUsuario,
            int idEmpresa,
            int idSucursal,
            int idArea,
            CancellationToken ct)
        {
            var detalle = await _context.UsuariosDetalle.AsNoTracking()
                .FirstOrDefaultAsync(d => d.IdUsuario == idUsuario, ct);

            if (detalle is not null && detalle.IdEmpresa != idEmpresa)
            {
                var permisos = await _permissionService.GetPermissionsAsync(idUsuario);
                if (!permisos.Contains(Permissions.OrdenesCompra.CambiarEmpresa))
                {
                    return CommonErrors.Validation(
                        "IdEmpresa",
                        "No tienes permiso para crear o editar ├│rdenes con otra empresa.");
                }
            }

            var sucursalValida = await _context.Sucursales.AsNoTracking()
                .AnyAsync(s => s.IdSucursal == idSucursal && s.IdEmpresa == idEmpresa, ct);
            if (!sucursalValida)
            {
                return CommonErrors.Validation(
                    "IdSucursal",
                    "La sucursal seleccionada no pertenece a la empresa de la orden.");
            }

            var areaValida = await _context.Areas.AsNoTracking()
                .AnyAsync(a => a.IdArea == idArea && a.IdEmpresa == idEmpresa, ct);
            if (!areaValida)
            {
                return CommonErrors.Validation(
                    "IdArea",
                    "El ├írea seleccionada no pertenece a la empresa de la orden.");
            }

            return Result.Success;
        }

        private async Task<ErrorOr<Success>> ValidarFirmaUsuarioAsync(int idUsuario)
        {
            var tieneFirmaLegacy = await _profileService.HasFirmaLegacyAsync(idUsuario);
            if (tieneFirmaLegacy.IsError)
                return tieneFirmaLegacy.Errors;

            if (tieneFirmaLegacy.Value)
                return Result.Success;

            var tieneFirma = await _profileService.HasFirmaAsync(idUsuario);
            if (tieneFirma.IsError)
                return tieneFirma.Errors;

            if (!tieneFirma.Value)
                return CommonErrors.Validation("Firma", "El usuario no tiene una firma digital registrada. C├írguela en Configuraci├│n > Perfil para continuar.");

            return Result.Success;
        }

        internal static decimal CalcularTotalPartida(CreatePartidaRequest p)
        {
            decimal subtotal = (p.PrecioUnitario * p.Cantidad) - p.Descuento;

            decimal total = subtotal * (1 + p.PorcentajeIva / 100)
                            - p.TotalRetenciones
                            + p.OtrosImpuestos
                            + (p.AjusteRedondeo ?? 0m);

            return total;
        }

        internal static void AplicarPuestosDeAsistencias(Dictionary<int, UsuarioInfo> usuariosInfo, IEnumerable<VwEmpleado> empleados)
        {
            var datosPorCorreo = empleados
                .Where(e => !string.IsNullOrWhiteSpace(e.Correo))
                .GroupBy(e => e.Correo!.Trim(), StringComparer.OrdinalIgnoreCase)
                .ToDictionary(
                    g => g.Key,
                    g => (
                        Puesto: g.Select(e => e.Puesto?.Trim()).FirstOrDefault(p => !string.IsNullOrWhiteSpace(p)),
                        Departamento: g.Select(e => e.Departamento?.Trim()).FirstOrDefault(d => !string.IsNullOrWhiteSpace(d))
                    ),
                    StringComparer.OrdinalIgnoreCase);
            if (datosPorCorreo.Count == 0) return;

            foreach (var id in usuariosInfo.Keys.ToList())
            {
                var info = usuariosInfo[id];
                if (string.IsNullOrWhiteSpace(info.Correo)) continue;
                if (!datosPorCorreo.TryGetValue(info.Correo.Trim(), out var datos)) continue;

                usuariosInfo[id] = info with
                {
                    Puesto = datos.Puesto ?? info.Puesto,
                    Departamento = datos.Departamento ?? info.Departamento
                };
            }
        }

        private async Task AsignarPuestosDesdeAsistenciasAsync(Dictionary<int, UsuarioInfo> usuariosInfo)
        {
            try
            {
                var correos = usuariosInfo.Values
                    .Where(u => !string.IsNullOrWhiteSpace(u.Correo))
                    .Select(u => u.Correo!.Trim())
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .ToList();
                if (correos.Count == 0) return;

                var empleados = await _asistenciasContext.VwEmpleados.AsNoTracking()
                    .Where(e => e.Correo != null && correos.Contains(e.Correo))
                    .ToListAsync();

                AplicarPuestosDeAsistencias(usuariosInfo, empleados);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "No se pudieron obtener puestos desde Asistencias.dbo.vwEmpleados; se conservan los puestos actuales.");
            }
        }

        private static OrdenCompraResponse ToResponse(
            OrdenCompra o,
            Dictionary<int, UsuarioInfo>? usuariosInfo = null,
            Dictionary<int, string>? uomNombres = null,
            Dictionary<int, string>? formasPagoNombres = null,
            Dictionary<int, string>? nombresTraslados = null,
            IReadOnlyDictionary<int, string>? nombresWorkflow = null) => new()
        {
            IdOrden = o.IdOrden,
            Folio = o.Folio,
            IdEmpresa = o.IdEmpresa,
            EmpresaNombre = o.Empresa?.NombreNormalizado ?? o.Empresa?.Nombre,
            IdSucursal = o.IdSucursal,
            SucursalNombre = o.Sucursal?.NombreNormalizado ?? o.Sucursal?.Nombre,
            IdArea = o.IdArea,
            AreaNombre = o.Area?.NombreNormalizado ?? o.Area?.Nombre,
            IdTipoGasto = o.IdTipoGasto,
            TipoGastoNombre = o.TipoGasto?.Nombre,
            IdsCuentasBancarias = string.IsNullOrEmpty(o.IdsCuentasBancarias)
                ? null
                : DeserializeCuentasYFormasPago(o.IdsCuentasBancarias)?.IdsCuentasBancarias,
            IdsFormaPago = string.IsNullOrEmpty(o.IdsCuentasBancarias)
                ? null
                : DeserializeCuentasYFormasPago(o.IdsCuentasBancarias)?.IdsFormaPago,
            FormasPagoNombres = formasPagoNombres != null && !string.IsNullOrEmpty(o.IdsCuentasBancarias)
                ? DeserializeCuentasYFormasPago(o.IdsCuentasBancarias)?.IdsFormaPago?
                    .Where(id => formasPagoNombres.ContainsKey(id))
                    .Select(id => formasPagoNombres[id])
                    .ToList()
                : null,
            NumeroMensualidades = string.IsNullOrEmpty(o.IdsCuentasBancarias)
                ? null
                : DeserializeCuentasYFormasPago(o.IdsCuentasBancarias)?.NumeroMensualidades,
            CuentaPagoTesorero = OrdenCompraDocumentoJson.LeerCuentaPagoTesorero(o.IdsCuentasBancarias),
            Historial = OrdenCompraDocumentoJson.LeerHistorial(o.IdsCuentasBancarias),
            IdEstado = o.IdEstado,
            EstadoNombre = o.Estado?.Nombre,
            EstadoColor = o.Estado?.ColorHex,
            IdWorkflow = o.IdWorkflow,
            NombreWorkflow = nombresWorkflow != null && nombresWorkflow.TryGetValue(o.IdWorkflow, out var nombreWorkflow) ? nombreWorkflow : null,
            IdPasoActual = o.IdPasoActual,
            IdProveedor = o.IdProveedor,
            RazonSocialProveedor = o.Proveedor?.RazonSocial,
            IdUsuarioCreador = o.IdUsuarioCreador,
            SolicitanteNombre = usuariosInfo != null && usuariosInfo.TryGetValue(o.IdUsuarioCreador, out var ui) ? ui.Nombre : null,
            SolicitantePuesto = usuariosInfo != null && usuariosInfo.TryGetValue(o.IdUsuarioCreador, out ui) ? ui.Puesto.PuestoVisible() : null,
            SolicitanteArea = usuariosInfo != null && usuariosInfo.TryGetValue(o.IdUsuarioCreador, out ui) ? ui.Departamento : null,
            SolicitanteCorreo = usuariosInfo != null && usuariosInfo.TryGetValue(o.IdUsuarioCreador, out ui) ? ui.Correo : null,
            SinDatosFiscales = o.SinDatosFiscales,
            NotaFormaPago = o.NotaFormaPago,
            NotasGenerales = o.NotasGenerales,
            FacturarA = o.FacturarA,
            DomicilioEntrega = o.DomicilioEntrega,
            IdCentroCosto = o.IdCentroCosto,
            CentroCostoNombre = o.CentroCosto?.Nombre,
            IdCuentaContable = o.IdCuentaContable,
            CuentaContableNumero = o.CuentaContable?.Cuenta,
            CuentaContableDescripcion = o.CuentaContable?.Descripcion,
            RequiereComprobacionPago = o.RequiereComprobacionPago,
            RequiereComprobacionGasto = o.RequiereComprobacionGasto,
            RequierePagoAnticipado = o.RequierePagoAnticipado,
            FechaSolicitud = o.FechaSolicitud,
            FechaLimitePago = o.FechaLimitePago,
            FechaAutorizacion = o.FechaAutorizacion,
            FechaPago = o.FechaPago,
            FechaCierre = o.FechaCierre,
            FechaRechazo = o.FechaRechazo,
            FechaCancelacion = o.FechaCancelacion,
            FechaCreacion = o.FechaCreacion,
            Subtotal = o.Subtotal,
            TotalIva = o.TotalIva,
            Total = o.Total,
            IdMoneda = o.IdMoneda,
            MonedaCodigo = o.Moneda?.Codigo,
            MonedaSimbolo = o.Moneda?.Simbolo,
            TipoCambioAplicado = o.TipoCambioAplicado,
            FolioTransporte = o.FolioTransporte,
            NombreTraslado = o.FolioTransporte.HasValue && nombresTraslados != null && nombresTraslados.TryGetValue(o.FolioTransporte.Value, out var nTraslado) ? nTraslado : null,
            Partidas = (o.Partidas ?? Enumerable.Empty<OrdenCompraPartida>()).OrderBy(p => p.NumeroPartida).Select(p => new OrdenCompraPartidaResponse
            {
                IdPartida = p.IdPartida,
                NumeroPartida = p.NumeroPartida,
                Descripcion = p.Descripcion,
                Cantidad = p.Cantidad,
                IdUnidadMedida = p.IdUnidadMedida,
                UnidadMedidaNombre = uomNombres != null && uomNombres.TryGetValue(p.IdUnidadMedida, out var un) ? un : null,
                PrecioUnitario = p.PrecioUnitario,
                Descuento = p.Descuento,
                IdTipoImpuesto = p.IdTipoImpuesto,
                PorcentajeIva = p.PorcentajeIva,
                TotalRetenciones = p.TotalRetenciones,
                OtrosImpuestos = p.OtrosImpuestos,
                AjusteRedondeo = p.AjusteRedondeo,
                Deducible = p.Deducible,
                Total = p.Total,
                IdProveedor = p.IdProveedor,
                IdsCuentasBancarias = p.IdsCuentasBancarias,
                RequiereFactura = p.RequiereFactura,
                TipoComprobante = p.TipoComprobante,
                CantidadFacturada = p.CantidadFacturada,
                ImporteFacturado = p.ImporteFacturado,
                EstadoFacturacion = p.EstadoFacturacion
            }).ToList()
        };

        private static string? SerializeCuentasYFormasPago(string? jsonActual, List<int>? idsCuentas, List<int>? idsFormasPago, int? numeroMensualidades)
        {
            if (idsCuentas == null && idsFormasPago == null && numeroMensualidades == null) return jsonActual;
            return OrdenCompraDocumentoJson.MergeClavesJson(jsonActual, new Dictionary<string, object?>
            {
                ["IdsCuentasBancarias"] = idsCuentas ?? new List<int>(),
                ["IdsFormaPago"] = idsFormasPago ?? new List<int>(),
                ["NumeroMensualidades"] = numeroMensualidades
            });
        }

        private static CuentasBancariasYFormasPago? DeserializeCuentasYFormasPago(string? json)
        {
            if (string.IsNullOrEmpty(json)) return null;
            try
            {
                return System.Text.Json.JsonSerializer.Deserialize<CuentasBancariasYFormasPago>(json);
            }
            catch
            {
                try
                {
                    var idsAntiguo = System.Text.Json.JsonSerializer.Deserialize<List<int>>(json);
                    return new CuentasBancariasYFormasPago { IdsCuentasBancarias = idsAntiguo ?? new List<int>() };
                }
                catch
                {
                    return null;
                }
            }
        }

        private async Task<ErrorOr<Success>> ValidarFolioTransporteAsync(CreateOrdenCompraRequest request, int? idOrden, CancellationToken ct)
        {
            var esTransportes = await _context.TiposGasto.AsNoTracking()
                .AnyAsync(t => t.IdTipoGasto == request.IdTipoGasto
                            && t.NombreNormalizado != null
                            && t.NombreNormalizado.ToLower().Contains("transport"), ct);

            if (!esTransportes)
                return Result.Success;

            if (!request.FolioTransporte.HasValue)
                return CommonErrors.Validation("FolioTransporte", "Para tipo de gasto 'Transportes' el folio de transporte es obligatorio");

            var folio = request.FolioTransporte.Value;

            var existe = await _asokamContext.EnviosCab.AsNoTracking()
                .AnyAsync(e => e.CodigoEnvio == folio && e.TipoTraslado == "transporte externo", ct);
            if (!existe)
                return CommonErrors.Validation("FolioTransporte", "El folio de transporte no existe o no es un transporte externo v├ílido");

            var estados = await _context.WorkflowEstados
                .Where(e => e.Activo)
                .ToDictionaryAsync(e => e.Codigo!, e => e.IdEstado, ct);
            var idRechazada = estados.GetValueOrDefault(WorkflowEstadoCodigo.RECHAZADA);
            var idCancelada = estados.GetValueOrDefault(WorkflowEstadoCodigo.CANCELADA);

            var usado = await _context.OrdenesCompra.AsNoTracking()
                .AnyAsync(o => o.FolioTransporte == folio
                            && (idOrden == null || o.IdOrden != idOrden)
                            && o.IdEstado != idRechazada
                            && o.IdEstado != idCancelada, ct);

            if (usado)
                return CommonErrors.Conflict("FolioTransporte", "Este folio de transporte ya fue utilizado en otra orden");

            return Result.Success;
        }
    }
}
