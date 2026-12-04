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

        public async Task<IReadOnlyDictionary<(int IdWorkflow, int IdUsuario, int Nivel), JefeEfectivoResult>>
            ResolverJefesEfectivosAsync(
                IEnumerable<(int IdWorkflow, int IdUsuario, int Nivel)> claves,
                CancellationToken ct = default)
        {
            var resultado = new Dictionary<(int IdWorkflow, int IdUsuario, int Nivel), JefeEfectivoResult>();
            var solicitudes = claves.Distinct().ToList();
            if (solicitudes.Count == 0)
                return resultado;

            var validas = new List<(int IdWorkflow, int IdUsuario, int Nivel)>();
            foreach (var clave in solicitudes)
            {
                if (clave.Nivel < 1 || clave.Nivel > MaxNivel)
                    resultado[clave] = new(null, MotivoOmisionJefe.CadenaRota);
                else
                    validas.Add(clave);
            }

            if (validas.Count == 0)
                return resultado;

            var usuarios = validas.Select(clave => clave.IdUsuario).Distinct().ToList();

            var configuraciones = await _context.EmpleadoJefesConfig
                .AsNoTracking()
                .Where(c => c.Activo && usuarios.Contains(c.IdUsuario))
                .Select(c => new { c.IdUsuario, c.Nivel, c.Aplica })
                .ToListAsync(ct);

            var configPorUsuario = configuraciones
                .GroupBy(c => c.IdUsuario)
                .ToDictionary(
                    grupo => grupo.Key,
                    grupo => grupo
                        .GroupBy(c => c.Nivel)
                        .ToDictionary(nivel => nivel.Key, nivel => nivel.First().Aplica));

            bool AplicaNivel(int idUsuario, int nivel)
            {
                if (!configPorUsuario.TryGetValue(idUsuario, out var niveles) || niveles.Count == 0)
                    return true;
                return niveles.TryGetValue(nivel, out var aplica) && aplica;
            }

            var overrides = await _context.EmpleadoJefesOverride
                .AsNoTracking()
                .Where(o => o.Activo && usuarios.Contains(o.IdUsuario))
                .Select(o => new { o.IdUsuario, o.Nivel, o.IdUsuarioJefe })
                .ToListAsync(ct);

            var overridePorClave = overrides
                .Where(o => o.IdUsuarioJefe != 0)
                .GroupBy(o => (o.IdUsuario, o.Nivel))
                .ToDictionary(grupo => grupo.Key, grupo => grupo.First().IdUsuarioJefe);

            var conOverride = new List<(int IdWorkflow, int IdUsuario, int Nivel)>();
            var sinOverride = new List<(int IdWorkflow, int IdUsuario, int Nivel)>();

            foreach (var clave in validas)
            {
                if (!AplicaNivel(clave.IdUsuario, clave.Nivel))
                {
                    resultado[clave] = new(null, MotivoOmisionJefe.ConfigNoAplica);
                    continue;
                }

                if (overridePorClave.ContainsKey((clave.IdUsuario, clave.Nivel)))
                    conOverride.Add(clave);
                else
                    sinOverride.Add(clave);
            }

            var usuariosSinOverride = sinOverride.Select(clave => clave.IdUsuario).Distinct().ToList();
            var nominaPorUsuario = new Dictionary<int, long>();

            if (usuariosSinOverride.Count > 0)
            {
                var detalles = await _context.UsuariosDetalle
                    .AsNoTracking()
                    .Where(d => d.Activo && usuariosSinOverride.Contains(d.IdUsuario))
                    .Select(d => new { d.IdUsuario, d.NumeroEmpleado })
                    .ToListAsync(ct);

                foreach (var detalle in detalles)
                {
                    if (long.TryParse(detalle.NumeroEmpleado?.Trim(), out var nomina))
                        nominaPorUsuario[detalle.IdUsuario] = nomina;
                }

                var faltantes = usuariosSinOverride
                    .Where(id => !nominaPorUsuario.ContainsKey(id))
                    .ToList();

                if (faltantes.Count > 0)
                {
                    var porAsistencias = await _empleadoRepository
                        .ResolverNominasPorUsuariosAsync(faltantes, ct);
                    foreach (var (idUsuario, nomina) in porAsistencias)
                        nominaPorUsuario[idUsuario] = nomina;
                }
            }

            var jefesPorNomina = new Dictionary<
                long,
                (long? Nivel1, long? Nivel2, long? Nivel3, long? Nivel4, long? Nivel5)>();
            var nominas = nominaPorUsuario.Values.Distinct().ToList();

            if (nominas.Count > 0)
            {
                var filas = await _asistenciasContext.VwEmpleadosYJefes
                    .AsNoTracking()
                    .Where(e => e.Nomina.HasValue && nominas.Contains(e.Nomina.Value))
                    .Select(e => new
                    {
                        e.Nomina,
                        e.NominaJefe,
                        e.NominaJefe2,
                        e.NominaJefe3,
                        e.NominaJefe4,
                        e.NominaJefe5,
                    })
                    .ToListAsync(ct);

                foreach (var fila in filas)
                {
                    if (fila.Nomina.HasValue)
                    {
                        jefesPorNomina[fila.Nomina.Value] = (
                            fila.NominaJefe,
                            fila.NominaJefe2,
                            fila.NominaJefe3,
                            fila.NominaJefe4,
                            fila.NominaJefe5);
                    }
                }
            }

            long? ObtenerNominaJefe(int idUsuario, int nivel)
            {
                if (!nominaPorUsuario.TryGetValue(idUsuario, out var nomina))
                    return null;
                if (!jefesPorNomina.TryGetValue(nomina, out var jefes))
                    return null;

                return nivel switch
                {
                    1 => jefes.Nivel1,
                    2 => jefes.Nivel2,
                    3 => jefes.Nivel3,
                    4 => jefes.Nivel4,
                    5 => jefes.Nivel5,
                    _ => null,
                };
            }

            var jefePorClave = new Dictionary<(int IdWorkflow, int IdUsuario, int Nivel), int>();
            var nominasJefe = new List<long>();

            foreach (var clave in sinOverride)
            {
                var nominaJefe = ObtenerNominaJefe(clave.IdUsuario, clave.Nivel);
                if (nominaJefe.HasValue)
                    nominasJefe.Add(nominaJefe.Value);
                else
                    resultado[clave] = new(null, MotivoOmisionJefe.CadenaRota);
            }

            nominasJefe = nominasJefe.Distinct().ToList();
            if (nominasJefe.Count > 0)
            {
                var idsPorNomina = await _empleadoRepository
                    .ResolverIdsUsuarioPorNominasAsync(nominasJefe, ct);

                foreach (var clave in sinOverride)
                {
                    if (resultado.ContainsKey(clave))
                        continue;

                    var nominaJefe = ObtenerNominaJefe(clave.IdUsuario, clave.Nivel);
                    if (nominaJefe.HasValue && idsPorNomina.TryGetValue(nominaJefe.Value, out var idJefe))
                        jefePorClave[clave] = idJefe;
                    else
                        resultado[clave] = new(null, MotivoOmisionJefe.SinUsuario);
                }
            }

            var candidatos = new List<(
                (int IdWorkflow, int IdUsuario, int Nivel) Clave,
                int IdJefe)>();

            foreach (var clave in conOverride)
            {
                candidatos.Add((clave, overridePorClave[(clave.IdUsuario, clave.Nivel)]));
            }

            foreach (var (clave, idJefe) in jefePorClave)
            {
                candidatos.Add(((clave.IdWorkflow, clave.IdUsuario, clave.Nivel), idJefe));
            }

            if (candidatos.Count > 0)
            {
                var workflows = candidatos.Select(c => c.Clave.IdWorkflow).Distinct().ToList();
                var jefes = candidatos.Select(c => c.IdJefe).Distinct().ToList();

                var exclusiones = await _context.WorkflowJefesExcluidos
                    .AsNoTracking()
                    .Where(x =>
                        x.Activo &&
                        workflows.Contains(x.IdWorkflow) &&
                        jefes.Contains(x.IdUsuarioJefe))
                    .Select(x => new { x.IdWorkflow, x.IdUsuarioJefe })
                    .ToListAsync(ct);

                var excluidos = exclusiones
                    .Select(x => (x.IdWorkflow, x.IdUsuarioJefe))
                    .ToHashSet();

                foreach (var candidato in candidatos)
                {
                    if (excluidos.Contains((candidato.Clave.IdWorkflow, candidato.IdJefe)))
                        resultado[candidato.Clave] = new(null, MotivoOmisionJefe.Excluido);
                    else
                        resultado[candidato.Clave] = new(candidato.IdJefe, null);
                }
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
