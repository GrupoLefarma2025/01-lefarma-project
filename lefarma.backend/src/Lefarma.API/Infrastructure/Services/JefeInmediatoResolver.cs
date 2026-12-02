using HandlebarsDotNet;
using Lefarma.API.Domain.Entities.Config;
using Lefarma.API.Domain.Interfaces.Config;
using Lefarma.API.Domain.Interfaces.Rh;
using Lefarma.API.Domain.ValueObjects.Config;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Infrastructure.Data.Repositories.Rh;
using Microsoft.EntityFrameworkCore;

namespace Lefarma.API.Infrastructure.Services
{
    public class JefeInmediatoResolver : IJefeInmediatoResolver
    {
        private const int MaxNivel = 5; 

        private readonly AsistenciasDbContext _asistenciasContext;
        private readonly ApplicationDbContext _context;
        private readonly IEmpleadoRepository _empleadoRepository;

        public JefeInmediatoResolver(
            AsistenciasDbContext asistenciaContext,
            ApplicationDbContext context,
            IEmpleadoRepository empleadoRepository)
        {
            _asistenciasContext = asistenciaContext;
            _context = context;
            _empleadoRepository = empleadoRepository;
        }

        public Task<int?> ResolverIdUsuarioJefeAsync(int idUsuarioCreador, CancellationToken ct = default)
            => ResolverIdUsuarioJefePorNivelAsync(idUsuarioCreador, 1, ct);

        public async Task<int?> ResolverIdUsuarioJefePorNivelAsync(
            int idUsuarioCreador, int nivel, CancellationToken ct = default)
        {
            var jefe = await ResolverJefeEfectivoAsync(0, idUsuarioCreador, nivel, ct);
            return jefe.IdUsuario;
        }

        public async Task<bool> AplicaNivelJefeAsync(
            int idUsuarioCreador, int nivel, CancellationToken ct = default)
        {
            var config = await _context.EmpleadoJefesConfig
                .AsNoTracking()
                .Where(c => c.IdUsuario == idUsuarioCreador && c.Activo)
                .Select(c => new { c.Nivel, c.Aplica })
                .ToListAsync(ct);

            if (config.Count == 0)
                return true; 

            return config.FirstOrDefault(c => c.Nivel == nivel)?.Aplica ?? false;
        }

        public async Task<JefeEfectivoResult> ResolverJefeEfectivoAsync(
            int idWorkflow, int idUsuarioCreador, int nivel, CancellationToken ct = default)
                {
                    if (nivel < 1 || nivel > MaxNivel)
                        return new(null, MotivoOmisionJefe.CadenaRota);

                    if (!await AplicaNivelJefeAsync(idUsuarioCreador, nivel, ct))
                        return new(null, MotivoOmisionJefe.ConfigNoAplica);

                    var over = await _context.EmpleadoJefesOverride
                        .AsNoTracking()
                .Where(o => o.IdUsuario == idUsuarioCreador && o.Nivel == nivel && o.Activo)
                .Select(o => o.IdUsuarioJefe)
                .FirstOrDefaultAsync(ct);

            if (over != default)
            {
                var excluido = await _context.WorkflowJefesExcluidos
                    .AsNoTracking()
                    .AnyAsync(x => x.IdWorkflow == idWorkflow && x.Activo && x.IdUsuarioJefe == over, ct);
                if (excluido)
                    return new (null, MotivoOmisionJefe.Excluido);

                return new (over, null);
            }

            var nominaJefe = await ResolverNominaJefeAsync(idUsuarioCreador, nivel, ct);
            if (!nominaJefe.HasValue)
                return new (null, MotivoOmisionJefe.CadenaRota);

            var idUsuarioJefe = await _empleadoRepository.ResolverIdUsuarioPorNominaAsync(nominaJefe.Value, ct);
            if (!idUsuarioJefe.HasValue)
                return new (null, MotivoOmisionJefe.SinUsuario);

            var excluido2 = await _context.WorkflowJefesExcluidos
                .AsNoTracking()
                .AnyAsync(x => x.IdWorkflow == idWorkflow && x.Activo && x.IdUsuarioJefe == idUsuarioJefe.Value, ct);
            if (excluido2)
                return new (null, MotivoOmisionJefe.Excluido);

            return new (idUsuarioJefe, null);
        }

        public async Task<Dictionary<(int IdWorkflow, int IdUsuarioCreador, int Nivel), JefeEfectivoResult>> ResolverJefesEfectivosAsync(
            IEnumerable<(int IdWorkflow, int IdUsuarioCreador, int Nivel)> solicitudes,
            CancellationToken ct = default)
        {
            var claves = solicitudes.Distinct().ToList();
            var resultado = new Dictionary<(int IdWorkflow, int IdUsuarioCreador, int Nivel), JefeEfectivoResult>();
            if (claves.Count == 0)
                return resultado;

            var idsUsuarios = claves.Select(c => c.IdUsuarioCreador).Distinct().ToList();
            var idsWorkflows = claves.Select(c => c.IdWorkflow).Distinct().ToList();

            var configPorUsuario = (await _context.EmpleadoJefesConfig
                    .AsNoTracking()
                    .Where(c => c.Activo && idsUsuarios.Contains(c.IdUsuario))
                    .Select(c => new { c.IdUsuario, c.Nivel, c.Aplica })
                    .ToListAsync(ct))
                .ToLookup(c => c.IdUsuario);

            var overridePorNivel = (await _context.EmpleadoJefesOverride
                    .AsNoTracking()
                    .Where(o => o.Activo && idsUsuarios.Contains(o.IdUsuario))
                    .Select(o => new { o.IdUsuario, o.Nivel, o.IdUsuarioJefe })
                    .ToListAsync(ct))
                .GroupBy(o => (o.IdUsuario, o.Nivel))
                .ToDictionary(g => g.Key, g => g.First().IdUsuarioJefe);

            var excluidos = (await _context.WorkflowJefesExcluidos
                    .AsNoTracking()
                    .Where(x => x.Activo && idsWorkflows.Contains(x.IdWorkflow))
                    .Select(x => new { x.IdWorkflow, x.IdUsuarioJefe })
                    .ToListAsync(ct))
                .Select(x => (x.IdWorkflow, x.IdUsuarioJefe))
                .ToHashSet();

            var nominaPorUsuario = await _empleadoRepository.ResolverNominaDeCadaUsuarioAsync(idsUsuarios, ct);
            var nominas = nominaPorUsuario.Values.Distinct().ToList();

            var cadenaPorNomina = nominas.Count == 0
                ? new Dictionary<long, long?[]>()
                : (await _asistenciasContext.VwEmpleadosYJefes
                        .AsNoTracking()
                        .Where(ej => ej.Nomina.HasValue && nominas.Contains(ej.Nomina.Value))
                        .Select(ej => new { ej.Nomina, ej.NominaJefe, ej.NominaJefe2, ej.NominaJefe3, ej.NominaJefe4, ej.NominaJefe5 })
                        .ToListAsync(ct))
                    .GroupBy(ej => ej.Nomina!.Value)
                    .ToDictionary(
                        g => g.Key,
                        g =>
                        {
                            var fila = g.First();
                            return new[] { fila.NominaJefe, fila.NominaJefe2, fila.NominaJefe3, fila.NominaJefe4, fila.NominaJefe5 };
                        });

            var nominasJefe = cadenaPorNomina.Values
                .SelectMany(cadena => cadena)
                .Where(n => n.HasValue)
                .Select(n => n!.Value)
                .Distinct()
                .ToList();
            var idUsuarioPorNominaJefe = await _empleadoRepository.ResolverIdsUsuarioPorNominasAsync(nominasJefe, ct);

            foreach (var clave in claves)
            {
                var (idWorkflow, idUsuarioCreador, nivel) = clave;

                if (nivel < 1 || nivel > MaxNivel)
                {
                    resultado[clave] = new(null, MotivoOmisionJefe.CadenaRota);
                    continue;
                }

                var config = configPorUsuario[idUsuarioCreador].ToList();
                var aplica = config.Count == 0 || (config.FirstOrDefault(c => c.Nivel == nivel)?.Aplica ?? false);
                if (!aplica)
                {
                    resultado[clave] = new(null, MotivoOmisionJefe.ConfigNoAplica);
                    continue;
                }

                if (overridePorNivel.TryGetValue((idUsuarioCreador, nivel), out var over) && over != default)
                {
                    resultado[clave] = excluidos.Contains((idWorkflow, over))
                        ? new(null, MotivoOmisionJefe.Excluido)
                        : new(over, null);
                    continue;
                }

                long? nominaJefe = null;
                if (nominaPorUsuario.TryGetValue(idUsuarioCreador, out var nominaCreador)
                    && cadenaPorNomina.TryGetValue(nominaCreador, out var cadena))
                {
                    nominaJefe = cadena[nivel - 1];
                }

                if (!nominaJefe.HasValue)
                {
                    resultado[clave] = new(null, MotivoOmisionJefe.CadenaRota);
                    continue;
                }

                if (!idUsuarioPorNominaJefe.TryGetValue(nominaJefe.Value, out var idUsuarioJefe))
                {
                    resultado[clave] = new(null, MotivoOmisionJefe.SinUsuario);
                    continue;
                }

                resultado[clave] = excluidos.Contains((idWorkflow, idUsuarioJefe))
                    ? new(null, MotivoOmisionJefe.Excluido)
                    : new(idUsuarioJefe, null);
            }

            return resultado;
        }

        private async Task<long?> ResolverNominaJefeAsync(
            int idUsuarioCreador, int nivel, CancellationToken ct)
        {
            var nominaCreador = await _empleadoRepository.ResolverNominaPorUsuarioAsync(idUsuarioCreador, ct);
            if (!nominaCreador.HasValue)
                return null;

            var fila = await _asistenciasContext.VwEmpleadosYJefes
                .AsNoTracking()
                .Where(ej => ej.Nomina == nominaCreador.Value)
                .Select(ej => new { ej.NominaJefe, ej.NominaJefe2, ej.NominaJefe3, ej.NominaJefe4, ej.NominaJefe5 })
                .FirstOrDefaultAsync(ct);

            return nivel switch
            {
                1 => fila?.NominaJefe,
                2 => fila?.NominaJefe2,
                3 => fila?.NominaJefe3,
                4 => fila?.NominaJefe4,
                5 => fila?.NominaJefe5,
                _ => null
            };
        }

        public async Task<IReadOnlyDictionary<int, int>> ResolverIdsJefePorUsuariosAsync(
    IEnumerable<int> idsUsuariosCreador,
    CancellationToken cancellationToken = default)
        {
            var creadorList = idsUsuariosCreador.Distinct().ToList();
            if (creadorList.Count == 0)
                return new Dictionary<int, int>();

            var overrides = await _context.EmpleadoJefesOverride
                .AsNoTracking()
                .Where(o => o.Activo && o.Nivel == 1 && creadorList.Contains(o.IdUsuario))
                .ToDictionaryAsync(o => o.IdUsuario, o => o.IdUsuarioJefe, cancellationToken);

            var restantes = creadorList.Where(id => !overrides.ContainsKey(id)).ToList();
            if (restantes.Count == 0)
                return overrides;

            var nominaPorCreador = await _empleadoRepository.ResolverNominasPorUsuariosAsync(restantes, cancellationToken);
            if (nominaPorCreador.Count == 0)
                return overrides;

            var nominas = nominaPorCreador.Values.Distinct().ToList();

            var jefes = await _asistenciasContext.VwEmpleadosYJefes
                .AsNoTracking()
                .Where(ej => ej.Nomina.HasValue && nominas.Contains(ej.Nomina.Value) && ej.NominaJefe.HasValue)
                .Select(ej => new { ej.Nomina, ej.NominaJefe })
                .ToListAsync(cancellationToken);

            var nominaJefePorNomina = jefes
                .GroupBy(ej => ej.Nomina!.Value)
                .ToDictionary(g => g.Key, g => g.First().NominaJefe!.Value);

            if (nominaJefePorNomina.Count == 0)
                return overrides;

            var idUsuarioPorNominaJefe = await _empleadoRepository.ResolverIdsUsuarioPorNominasAsync(
                nominaJefePorNomina.Values.Distinct().ToList(),
                cancellationToken);

            var resultado = new Dictionary<int, int>(overrides);
            foreach (var creador in restantes)
            {
                if (nominaPorCreador.TryGetValue(creador, out var nomina)
                    && nominaJefePorNomina.TryGetValue(nomina, out var nominaJefe)
                    && idUsuarioPorNominaJefe.TryGetValue(nominaJefe, out var idJefe))
                {
                    resultado[creador] = idJefe;
                }
            }

            return resultado;
        }
    }
}
