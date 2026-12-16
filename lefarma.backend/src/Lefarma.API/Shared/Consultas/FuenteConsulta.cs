using System.Collections;
using System.Globalization;
using System.Linq.Expressions;
using System.Reflection;
using System.Text.Json;
using ErrorOr;
using Lefarma.API.Shared.Errors;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace Lefarma.API.Shared.Consultas;

public abstract class FuenteConsulta<T> : IFuenteConsulta where T : class
{
    private const int TamanoMaximo = 500;

    /// <summary>Más largo que cualquier columna buscable; uno mayor hace que SQL trunque el parámetro.</summary>
    private const int LargoMaximoTexto = 200;

    /// <summary>Las búsquedas de texto no distinguen mayúsculas ni acentos («Mexico» = «México»).</summary>
    private const string IntercalacionBusqueda = "Latin1_General_CI_AI";

    private static readonly Dictionary<string, HashSet<string>> OperadoresPorTipo = new(StringComparer.Ordinal)
    {
        [TiposColumnaConsulta.Texto] = ["eq", "ne", "contains", "startsWith", "in", "isNull", "notNull"],
        [TiposColumnaConsulta.Codigo] = ["eq", "ne", "contains", "startsWith", "in", "isNull", "notNull"],
        [TiposColumnaConsulta.Badge] = ["eq", "ne", "contains", "startsWith", "in", "isNull", "notNull"],
        [TiposColumnaConsulta.Numero] = ["eq", "ne", "gt", "gte", "lt", "lte", "between", "in", "isNull", "notNull"],
        [TiposColumnaConsulta.Moneda] = ["eq", "ne", "gt", "gte", "lt", "lte", "between", "in", "isNull", "notNull"],
        [TiposColumnaConsulta.Fecha] = ["eq", "ne", "gt", "gte", "lt", "lte", "between", "in", "isNull", "notNull"],
        [TiposColumnaConsulta.FechaHora] = ["eq", "ne", "gt", "gte", "lt", "lte", "between", "in", "isNull", "notNull"],
        [TiposColumnaConsulta.Booleano] = ["eq", "ne", "isNull", "notNull"],
        [TiposColumnaConsulta.Json] = ["isNull", "notNull"]
    };

    private static readonly Dictionary<string, HashSet<string>> AgregadosPorTipo = new(StringComparer.Ordinal)
    {
        [TiposColumnaConsulta.Numero] = ["max", "min", "sum", "avg", "count"],
        [TiposColumnaConsulta.Moneda] = ["max", "min", "sum", "avg", "count"],
        [TiposColumnaConsulta.Fecha] = ["max", "min", "count"],
        [TiposColumnaConsulta.FechaHora] = ["max", "min", "count"],
        [TiposColumnaConsulta.Texto] = ["count"],
        [TiposColumnaConsulta.Codigo] = ["count"],
        [TiposColumnaConsulta.Badge] = ["count"],
        [TiposColumnaConsulta.Booleano] = ["count"],
        [TiposColumnaConsulta.Json] = ["count"]
    };

    private readonly List<ColumnaConsulta<T>> _columnas = [];
    private readonly List<AccionConsulta<T>> _acciones = [];
    private Expression<Func<T, object?>>? _rowKeyExpresion;
    private string _rowKeyId = string.Empty;
    private string? _ordenDefaultCampo;
    private bool _ordenDefaultDesc;

    protected int TamanoPredeterminado { get; set; } = 20;

    public abstract string Clave { get; }

    public abstract string PermisoLectura { get; }

    public ConsultaEsquema Esquema => new()
    {
        Fuente = Clave,
        RowKey = _rowKeyId,
        Columnas = _columnas.Select(c => new ColumnaEsquema
        {
            Id = c.Id,
            Etiqueta = c.Etiqueta,
            Tipo = c.Tipo,
            Ordenable = c.Ordenable,
            Filtrable = c.Filtrable,
            Buscable = c.Buscable,
            Opciones = c.Opciones?.ToList()
        }).ToList(),
        Acciones = _acciones.Select(a => new AccionEsquema
        {
            Id = a.Id,
            Etiqueta = a.Etiqueta,
            Icono = a.Icono,
            Variante = a.Variante,
            Confirmar = a.Confirmar
        }).ToList(),
        OrdenDefault = _ordenDefaultCampo is null
            ? []
            : [new OrdenConsulta { Campo = _ordenDefaultCampo, Desc = _ordenDefaultDesc }],
        TamanoDefault = TamanoPredeterminado
    };

    public abstract IQueryable<T> Query();

    protected void Columna(
        string id,
        string etiqueta,
        string tipo,
        Expression<Func<T, object?>> expresion,
        bool ordenable = false,
        bool filtrable = false,
        bool buscable = false,
        IReadOnlyList<OpcionEsquema>? opciones = null)
    {
        if (string.IsNullOrWhiteSpace(id))
        {
            throw new InvalidOperationException($"La fuente '{Clave}' declaró una columna sin id.");
        }

        if (_columnas.Any(c => c.Id == id))
        {
            throw new InvalidOperationException($"La fuente '{Clave}' declaró dos veces la columna '{id}'.");
        }

        if (!TiposColumnaConsulta.Todos.Contains(tipo))
        {
            throw new InvalidOperationException($"La columna '{id}' de la fuente '{Clave}' tiene un tipo no soportado: '{tipo}'.");
        }

        if (buscable && tipo is not (TiposColumnaConsulta.Texto or TiposColumnaConsulta.Codigo))
        {
            throw new InvalidOperationException($"La columna '{id}' de la fuente '{Clave}' solo puede ser buscable si es texto o código.");
        }

        _columnas.Add(new ColumnaConsulta<T>(id, etiqueta, tipo, expresion, ordenable, filtrable, buscable, opciones));
    }

    protected void Accion(
        string id,
        string etiqueta,
        string icono,
        string? permiso = null,
        Expression<Func<T, bool>>? visible = null,
        string variante = "default",
        string? confirmar = null)
    {
        if (variante is not ("default" or "destructive"))
        {
            throw new InvalidOperationException($"La acción '{id}' de la fuente '{Clave}' tiene una variante no soportada: '{variante}'.");
        }

        _acciones.Add(new AccionConsulta<T>(id, etiqueta, icono, permiso, visible, variante, confirmar));
    }

    protected void RowKey(string id, Expression<Func<T, object?>> expresion)
    {
        _rowKeyId = id;
        _rowKeyExpresion = expresion;
    }

    protected void OrdenPredeterminado(string campo, bool desc = false)
    {
        _ordenDefaultCampo = campo;
        _ordenDefaultDesc = desc;
    }

    public virtual async Task<ErrorOr<ConsultaResultado>> EjecutarAsync(
        ConsultaRequest request,
        IReadOnlySet<string> permisosUsuario,
        CancellationToken ct = default)
    {
        try
        {
            return await EjecutarValidadoAsync(request, permisosUsuario, ct);
        }
        catch (Exception ex) when (EsValorFueraDeRango(ex))
        {
            // SqlClient rechaza un parámetro que no cabe en la precisión de la columna (p. ej. un
            // decimal(18,2) con 1e17): es un dato inválido de quien consulta, no un fallo del servidor.
            return CommonErrors.Validation("filtros", "Un valor de filtro está fuera del rango que admite la columna.");
        }
    }

    private static bool EsValorFueraDeRango(Exception ex)
        => ex is SqlException { Number: 8115 }
           || (ex is ArgumentException or OverflowException && ex.TargetSite?.Module.Assembly.GetName().Name == "Microsoft.Data.SqlClient");

    private async Task<ErrorOr<ConsultaResultado>> EjecutarValidadoAsync(
        ConsultaRequest request,
        IReadOnlySet<string> permisosUsuario,
        CancellationToken ct)
    {
        if (_rowKeyExpresion is null)
        {
            return CommonErrors.Validation("fuente", $"La fuente '{Clave}' no declaró su llave de fila.");
        }

        var pagina = request.Pagina ?? 1;
        if (pagina < 1)
        {
            return CommonErrors.Validation("pagina", "La página debe ser mayor o igual a 1.");
        }

        var tamano = request.Tamano ?? TamanoPredeterminado;
        if (tamano < 1 || tamano > TamanoMaximo)
        {
            return CommonErrors.Validation("tamano", $"El tamaño de página debe estar entre 1 y {TamanoMaximo}.");
        }

        if ((long)(pagina - 1) * tamano > int.MaxValue)
        {
            return CommonErrors.Validation("pagina", "La página está fuera del rango de resultados.");
        }

        if (request.Buscar is { Length: > LargoMaximoTexto })
        {
            return CommonErrors.Validation("buscar", $"La búsqueda admite hasta {LargoMaximoTexto} caracteres.");
        }

        var columnas = ResolverColumnas(request.Columnas, out var errorColumnas);
        if (errorColumnas is not null)
        {
            return errorColumnas.Value;
        }

        var agregadosConsultados = ResolverAgregados(request.Agregados, out var errorAgregados);
        if (errorAgregados is not null)
        {
            return errorAgregados.Value;
        }

        var query = Query().AsNoTracking();
        var parametroBusqueda = Expression.Parameter(typeof(T), "fila");

        if (!string.IsNullOrWhiteSpace(request.Buscar))
        {
            var textoBuscable = TextoBuscable(request.Buscar);
            if (textoBuscable.Length == 0)
            {
                // Solo traía caracteres que SQL Server ignora al comparar (emoji, control, U+FFFD):
                // sin esto la búsqueda equivaldría a vacía y devolvería todos los registros.
                query = query.Where(_ => false);
            }
            else
            {
                var predicadoBusqueda = ConstruirBusqueda(textoBuscable, parametroBusqueda);
                if (predicadoBusqueda is not null)
                {
                    query = query.Where(predicadoBusqueda);
                }
            }
        }

        foreach (var filtro in request.Filtros ?? [])
        {
            var columna = _columnas.FirstOrDefault(c => c.Id == filtro.Campo);
            if (columna is null)
            {
                return CommonErrors.Validation("filtros", $"La columna de filtro '{filtro.Campo}' no está declarada.");
            }

            if (!columna.Filtrable)
            {
                return CommonErrors.Validation("filtros", $"La columna '{filtro.Campo}' no admite filtros.");
            }

            var predicadoFiltro = ConstruirFiltro(columna, filtro, out var errorFiltro);
            if (errorFiltro is not null)
            {
                return errorFiltro.Value;
            }

            query = query.Where(predicadoFiltro!);
        }

        var totalCount = await query.CountAsync(ct);

        var consultaOrdenada = AplicarOrden(query, request.Orden, out var errorOrden);
        if (errorOrden is not null)
        {
            return errorOrden.Value;
        }

        var accionesProyectadas = _acciones
            .Where(a => a.Visible is not null && (a.Permiso is null || permisosUsuario.Contains(a.Permiso)))
            .ToList();

        var parametro = Expression.Parameter(typeof(T), "fila");
        var argumentos = new List<Expression>(1 + columnas.Count + accionesProyectadas.Count)
        {
            Empaquetar(CuerpoConParametro(_rowKeyExpresion!, parametro))
        };
        argumentos.AddRange(columnas.Select(c => Empaquetar(CuerpoConParametro(c.Expresion, parametro))));
        argumentos.AddRange(accionesProyectadas.Select(a => Empaquetar(CuerpoConParametro(a.Visible!, parametro))));

        var selector = Expression.Lambda<Func<T, object?[]>>(
            Expression.NewArrayInit(typeof(object), argumentos),
            parametro);

        var proyectadas = await consultaOrdenada!
            .Skip((pagina - 1) * tamano)
            .Take(tamano)
            .Select(selector)
            .ToListAsync(ct);

        var indicesVisibilidad = new Dictionary<string, int>(StringComparer.Ordinal);
        for (var i = 0; i < accionesProyectadas.Count; i++)
        {
            indicesVisibilidad[accionesProyectadas[i].Id] = columnas.Count + 1 + i;
        }

        var filas = new List<Dictionary<string, object?>>(proyectadas.Count);
        var accionesPorFila = new Dictionary<string, List<string>>(StringComparer.Ordinal);
        foreach (var valores in proyectadas)
        {
            var fila = new Dictionary<string, object?>(StringComparer.Ordinal);
            for (var i = 0; i < columnas.Count; i++)
            {
                fila[columnas[i].Id] = valores[i + 1];
            }

            if (!fila.ContainsKey(_rowKeyId))
            {
                fila[_rowKeyId] = valores[0];
            }

            filas.Add(fila);

            var visibles = new List<string>();
            foreach (var accion in _acciones)
            {
                if (accion.Permiso is not null && !permisosUsuario.Contains(accion.Permiso))
                {
                    continue;
                }

                if (accion.Visible is not null && valores[indicesVisibilidad[accion.Id]] is not true)
                {
                    continue;
                }

                visibles.Add(accion.Id);
            }

            if (visibles.Count == 0)
            {
                continue;
            }

            var clave = Convert.ToString(fila[_rowKeyId], CultureInfo.InvariantCulture) ?? string.Empty;
            accionesPorFila[clave] = visibles;
        }

        var agregados = await EjecutarAgregadosAsync(query, agregadosConsultados, ct);

        return new ConsultaResultado
        {
            Filas = filas,
            TotalCount = totalCount,
            Pagina = pagina,
            Tamano = tamano,
            TotalPages = (int)Math.Ceiling(totalCount / (double)tamano),
            Agregados = agregados,
            AccionesPorFila = accionesPorFila
        };
    }

    private List<ColumnaConsulta<T>> ResolverColumnas(List<string>? ids, out Error? error)
    {
        error = null;
        if (ids is null || ids.Count == 0)
        {
            return [.. _columnas];
        }

        var resultado = new List<ColumnaConsulta<T>>();
        foreach (var id in ids.Distinct(StringComparer.Ordinal))
        {
            var columna = _columnas.FirstOrDefault(c => c.Id == id);
            if (columna is null)
            {
                error = CommonErrors.Validation("columnas", $"La columna '{id}' no está declarada en la fuente '{Clave}'.");
                return [];
            }

            resultado.Add(columna);
        }

        return resultado;
    }

    private List<AgregadoResuelto> ResolverAgregados(List<AgregadoConsulta>? agregados, out Error? error)
    {
        error = null;
        var resultado = new List<AgregadoResuelto>();

        foreach (var agregado in agregados ?? [])
        {
            var columna = _columnas.FirstOrDefault(c => c.Id == agregado.Campo);
            if (columna is null)
            {
                error = CommonErrors.Validation("agregados", $"La columna de agregado '{agregado.Campo}' no está declarada.");
                return [];
            }

            var fn = (agregado.Fn ?? string.Empty).Trim().ToLowerInvariant();
            var permitidos = AgregadosPorTipo.GetValueOrDefault(columna.Tipo) ?? [];
            if (!permitidos.Contains(fn))
            {
                error = CommonErrors.Validation(
                    "agregados",
                    $"El agregado '{fn}' no está permitido para la columna '{agregado.Campo}' de tipo '{columna.Tipo}'.");
                return [];
            }

            resultado.Add(new AgregadoResuelto(columna, fn));
        }

        return resultado;
    }

    private Expression<Func<T, bool>>? ConstruirBusqueda(
        string texto,
        ParameterExpression parametro)
    {
        Expression? predicado = null;
        var textoParametro = ComoParametro(texto, typeof(string));

        foreach (var columna in _columnas.Where(c => c.Buscable))
        {
            var cuerpo = QuitarConversion(columna.Expresion.Body);
            if (cuerpo.Type != typeof(string))
            {
                continue;
            }

            var cuerpoConParametro = new ReemplazoParametro(columna.Expresion.Parameters[0], parametro).Visit(cuerpo);
            var contiene = Expression.Call(
                SinAcentos(cuerpoConParametro), MetodoContains, textoParametro);
            predicado = predicado is null ? contiene : Expression.OrElse(predicado, contiene);
        }

        return predicado is null ? null : Expression.Lambda<Func<T, bool>>(predicado, parametro);
    }

    private Expression<Func<T, bool>>? ConstruirFiltro(
        ColumnaConsulta<T> columna,
        FiltroConsulta filtro,
        out Error? error)
    {
        error = null;
        var op = (filtro.Op ?? string.Empty).Trim();
        var operadores = OperadoresPorTipo.GetValueOrDefault(columna.Tipo) ?? [];
        if (!operadores.Contains(op))
        {
            error = CommonErrors.Validation(
                "filtros",
                $"El operador '{op}' no está permitido para la columna '{columna.Id}' de tipo '{columna.Tipo}'.");
            return null;
        }

        var cuerpo = QuitarConversion(columna.Expresion.Body);
        Expression? predicado = null;

        switch (op)
        {
            case "eq":
            case "ne":
            {
                var constante = CrearConstante(filtro.Valor, cuerpo.Type, out var errorConstante);
                if (errorConstante is not null)
                {
                    error = CommonErrors.Validation("filtros", errorConstante);
                    return null;
                }

                predicado = op == "eq"
                    ? Expression.Equal(cuerpo, constante!)
                    : Expression.NotEqual(cuerpo, constante!);
                break;
            }

            case "contains":
            case "startsWith":
            {
                var texto = filtro.Valor is JsonElement { ValueKind: JsonValueKind.String } json
                    ? json.GetString()
                    : Convert.ToString(filtro.Valor, CultureInfo.InvariantCulture);
                if (texto is null)
                {
                    error = CommonErrors.Validation("filtros", $"El operador '{op}' requiere un valor de texto.");
                    return null;
                }

                if (texto.Length > LargoMaximoTexto)
                {
                    error = CommonErrors.Validation("filtros", $"El filtro de texto admite hasta {LargoMaximoTexto} caracteres.");
                    return null;
                }

                var buscable = TextoBuscable(texto);
                if (buscable.Length == 0 && texto.Length > 0)
                {
                    predicado = Expression.Constant(false);
                    break;
                }

                var metodo = op == "contains" ? MetodoContains : MetodoStartsWith;
                Expression patron = buscable.Length == 0
                    ? Expression.Constant(buscable, typeof(string))
                    : ComoParametro(buscable, typeof(string));
                predicado = Expression.Call(SinAcentos(cuerpo), metodo, patron);
                break;
            }

            case "gt":
            case "gte":
            case "lt":
            case "lte":
            {
                var constante = CrearConstante(filtro.Valor, cuerpo.Type, out var errorConstante);
                if (errorConstante is not null)
                {
                    error = CommonErrors.Validation("filtros", errorConstante);
                    return null;
                }

                if (constante is null)
                {
                    error = CommonErrors.Validation("filtros", $"El operador '{op}' requiere un valor.");
                    return null;
                }

                predicado = op switch
                {
                    "gt" => Expression.GreaterThan(cuerpo, constante),
                    "gte" => Expression.GreaterThanOrEqual(cuerpo, constante),
                    "lt" => Expression.LessThan(cuerpo, constante),
                    _ => Expression.LessThanOrEqual(cuerpo, constante)
                };
                break;
            }

            case "in":
            {
                if (!TryLista(filtro.Valor, out var valores, out var errorLista))
                {
                    error = CommonErrors.Validation("filtros", errorLista!);
                    return null;
                }

                var arreglo = Array.CreateInstance(cuerpo.Type, valores.Count);
                for (var i = 0; i < valores.Count; i++)
                {
                    var convertido = ValorDeFiltro(valores[i], cuerpo.Type, out var errorValor);
                    if (errorValor is not null)
                    {
                        error = CommonErrors.Validation("filtros", errorValor);
                        return null;
                    }

                    arreglo.SetValue(convertido, i);
                }

                predicado = Expression.Call(
                    typeof(Enumerable),
                    nameof(Enumerable.Contains),
                    [cuerpo.Type],
                    ComoParametro(arreglo, arreglo.GetType()),
                    cuerpo);
                break;
            }

            case "between":
            {
                if (!TryLista(filtro.Valor, out var valores, out var errorLista))
                {
                    error = CommonErrors.Validation("filtros", errorLista!);
                    return null;
                }

                if (valores.Count != 2)
                {
                    error = CommonErrors.Validation("filtros", "El operador 'between' requiere exactamente dos valores.");
                    return null;
                }

                var desde = CrearConstante(valores[0], cuerpo.Type, out var errorDesde);
                var hasta = CrearConstante(valores[1], cuerpo.Type, out var errorHasta);
                if (errorDesde is not null || errorHasta is not null)
                {
                    error = CommonErrors.Validation("filtros", errorDesde ?? errorHasta!);
                    return null;
                }

                predicado = Expression.AndAlso(
                    Expression.GreaterThanOrEqual(cuerpo, desde!),
                    Expression.LessThanOrEqual(cuerpo, hasta!));
                break;
            }

            case "isNull":
            case "notNull":
            {
                if (!AdmiteNulos(cuerpo.Type))
                {
                    error = CommonErrors.Validation("filtros", $"La columna '{columna.Id}' no admite valores nulos.");
                    return null;
                }

                var nulo = Expression.Constant(null, cuerpo.Type);
                predicado = op == "isNull"
                    ? Expression.Equal(cuerpo, nulo)
                    : Expression.NotEqual(cuerpo, nulo);
                break;
            }
        }

        return predicado is null
            ? null
            : Expression.Lambda<Func<T, bool>>(predicado, columna.Expresion.Parameters[0]);
    }

    private IQueryable<T>? AplicarOrden(
        IQueryable<T> query,
        List<OrdenConsulta>? orden,
        out Error? error)
    {
        error = null;
        var claves = new List<(Expression<Func<T, object?>> Expresion, bool Desc)>();
        var campos = new HashSet<string>(StringComparer.Ordinal);

        if (orden is null || orden.Count == 0)
        {
            if (_ordenDefaultCampo is not null)
            {
                var columnaDefault = _columnas.FirstOrDefault(c => c.Id == _ordenDefaultCampo);
                if (columnaDefault is not null)
                {
                    claves.Add((columnaDefault.Expresion, _ordenDefaultDesc));
                    campos.Add(_ordenDefaultCampo);
                }
            }
        }
        else
        {
            foreach (var item in orden)
            {
                var columna = _columnas.FirstOrDefault(c => c.Id == item.Campo);
                if (columna is null)
                {
                    error = CommonErrors.Validation("orden", $"La columna de orden '{item.Campo}' no está declarada.");
                    return null;
                }

                if (!columna.Ordenable)
                {
                    error = CommonErrors.Validation("orden", $"La columna '{item.Campo}' no admite orden.");
                    return null;
                }

                claves.Add((columna.Expresion, item.Desc));
                campos.Add(item.Campo);
            }
        }

        if (!campos.Contains(_rowKeyId))
        {
            claves.Add((_rowKeyExpresion!, false));
        }

        IQueryable<T> actual = query;
        var primera = true;
        foreach (var (expresion, desc) in claves)
        {
            var cuerpo = QuitarConversion(expresion.Body);
            var lambda = Expression.Lambda(cuerpo, expresion.Parameters[0]);
            var metodo = primera
                ? (desc ? nameof(Queryable.OrderByDescending) : nameof(Queryable.OrderBy))
                : (desc ? nameof(Queryable.ThenByDescending) : nameof(Queryable.ThenBy));

            var llamada = Expression.Call(
                typeof(Queryable),
                metodo,
                [typeof(T), cuerpo.Type],
                actual.Expression,
                Expression.Quote(lambda));

            actual = actual.Provider.CreateQuery<T>(llamada);
            primera = false;
        }

        return actual;
    }

    private static async Task<Dictionary<string, object?>> EjecutarAgregadosAsync(
        IQueryable<T> query,
        IReadOnlyList<AgregadoResuelto> agregados,
        CancellationToken ct)
    {
        var resultado = new Dictionary<string, object?>(StringComparer.Ordinal);
        if (agregados.Count == 0)
        {
            return resultado;
        }

        var grupo = Expression.Parameter(typeof(IGrouping<int, T>), "grupo");
        var llamadas = agregados.Select(a => Empaquetar(ConstruirAgregado(grupo, a))).ToArray();
        var selector = Expression.Lambda<Func<IGrouping<int, T>, object?[]>>(
            Expression.NewArrayInit(typeof(object), llamadas),
            grupo);

        var fila = await query
            .GroupBy(_ => 1)
            .Select(selector)
            .FirstOrDefaultAsync(ct);

        for (var i = 0; i < agregados.Count; i++)
        {
            resultado[agregados[i].Clave] = fila is null
                ? agregados[i].Fn == "count" ? 0 : null
                : fila[i];
        }

        return resultado;
    }

    private static Expression ConstruirAgregado(ParameterExpression grupo, AgregadoResuelto agregado)
    {
        if (agregado.Fn == "count")
        {
            return Expression.Call(typeof(Enumerable), nameof(Enumerable.Count), [typeof(T)], grupo);
        }

        var cuerpo = QuitarConversion(agregado.Columna.Expresion.Body);
        var tipoSeleccion = cuerpo.Type.IsValueType && Nullable.GetUnderlyingType(cuerpo.Type) is null
            ? typeof(Nullable<>).MakeGenericType(cuerpo.Type)
            : cuerpo.Type;

        var parametro = Expression.Parameter(typeof(T), "valor");
        var cuerpoConParametro = new ReemplazoParametro(agregado.Columna.Expresion.Parameters[0], parametro)
            .Visit(cuerpo)!;
        var selector = Expression.Lambda(
            typeof(Func<,>).MakeGenericType(typeof(T), tipoSeleccion),
            Expression.Convert(cuerpoConParametro, tipoSeleccion),
            parametro);

        var metodo = ResolverMetodoAgregado(agregado.Fn, tipoSeleccion);
        return Expression.Call(metodo, grupo, selector);
    }

    private static MethodInfo ResolverMetodoAgregado(string fn, Type tipoSeleccion)
    {
        var nombre = fn switch
        {
            "max" => nameof(Enumerable.Max),
            "min" => nameof(Enumerable.Min),
            "sum" => nameof(Enumerable.Sum),
            "avg" => nameof(Enumerable.Average),
            _ => throw new InvalidOperationException($"Agregado no soportado: '{fn}'.")
        };

        foreach (var metodo in typeof(Enumerable).GetMethods(BindingFlags.Public | BindingFlags.Static))
        {
            if (metodo.Name != nombre || !metodo.IsGenericMethodDefinition)
            {
                continue;
            }

            var parametros = metodo.GetParameters();
            if (parametros.Length != 2)
            {
                continue;
            }

            var selector = parametros[1].ParameterType;
            if (!selector.IsGenericType || selector.GetGenericTypeDefinition() != typeof(Func<,>))
            {
                continue;
            }

            if (metodo.GetGenericArguments().Length == 2)
            {
                return metodo.MakeGenericMethod(typeof(T), tipoSeleccion);
            }

            if (selector.GetGenericArguments()[1] != tipoSeleccion)
            {
                continue;
            }

            return metodo.MakeGenericMethod(typeof(T));
        }

        throw new InvalidOperationException($"No se encontró el agregado '{fn}' para el tipo '{tipoSeleccion}'.");
    }

    private static Expression CuerpoConParametro(LambdaExpression expresion, ParameterExpression parametro)
        => new ReemplazoParametro(expresion.Parameters[0], parametro)
            .Visit(QuitarConversion(expresion.Body))!;

    private static Expression Empaquetar(Expression expresion)
        => expresion.Type.IsValueType ? Expression.Convert(expresion, typeof(object)) : expresion;

    private static Expression? CrearConstante(object? valor, Type tipo, out string? error)
    {
        var convertido = ValorDeFiltro(valor, tipo, out error);
        if (error is not null)
        {
            return null;
        }

        if (convertido is null)
        {
            return Expression.Constant(null, tipo);
        }

        // Se envuelve en una caja para que EF lo mande como parámetro y no como literal: un DateTime
        // literal sale con 7 decimales y SQL Server no lo convierte a columnas datetime.
        return ComoParametro(convertido, tipo);
    }

    private static object? ValorDeFiltro(object? valor, Type tipo, out string? error)
    {
        error = null;

        if (valor is null)
        {
            if (!AdmiteNulos(tipo))
            {
                error = "La columna no admite valores nulos.";
            }

            return null;
        }

        var convertido = ConvertirValor(valor, tipo, out error);
        if (error is not null)
        {
            return null;
        }

        if (convertido is null && !AdmiteNulos(tipo))
        {
            error = "La columna no admite valores nulos.";
        }

        return convertido;
    }

    private static MemberExpression ComoParametro(object? valor, Type tipo)
    {
        var caja = Activator.CreateInstance(typeof(CajaValorConsulta<>).MakeGenericType(tipo), valor)!;
        return Expression.Field(Expression.Constant(caja), nameof(CajaValorConsulta<int>.Valor));
    }

    private static object? ConvertirValor(object? valor, Type tipo, out string? error)
    {
        error = null;
        var objetivo = Nullable.GetUnderlyingType(tipo) ?? tipo;

        if (valor is JsonElement elemento)
        {
            switch (elemento.ValueKind)
            {
                case JsonValueKind.Null:
                case JsonValueKind.Undefined:
                    return null;
                case JsonValueKind.True:
                case JsonValueKind.False:
                    if (objetivo == typeof(bool))
                    {
                        return elemento.GetBoolean();
                    }

                    error = $"El valor '{elemento.GetRawText()}' no es válido para el tipo '{objetivo.Name}'.";
                    return null;
                case JsonValueKind.Number:
                    return ConvertirNumero(elemento, objetivo, out error);
                case JsonValueKind.String:
                    valor = elemento.GetString();
                    break;
                default:
                    error = $"El valor '{elemento.GetRawText()}' no es válido para el tipo '{objetivo.Name}'.";
                    return null;
            }
        }

        if (valor is null)
        {
            return null;
        }

        if (objetivo == typeof(string))
        {
            var texto = Convert.ToString(valor, CultureInfo.InvariantCulture);
            if (texto is { Length: > LargoMaximoTexto })
            {
                error = $"El valor de texto admite hasta {LargoMaximoTexto} caracteres.";
                return null;
            }

            return texto;
        }

        if (objetivo == typeof(bool))
        {
            if (valor is bool booleano)
            {
                return booleano;
            }

            var texto = Convert.ToString(valor, CultureInfo.InvariantCulture);
            if (texto is not null && bool.TryParse(texto, out var parseado))
            {
                return parseado;
            }

            error = $"El valor '{valor}' no es válido para el tipo booleano.";
            return null;
        }

        if (objetivo == typeof(DateTime))
        {
            if (valor is DateTime fecha)
            {
                return fecha;
            }

            var texto = Convert.ToString(valor, CultureInfo.InvariantCulture);
            if (texto is not null && DateTime.TryParse(
                    texto,
                    CultureInfo.InvariantCulture,
                    DateTimeStyles.RoundtripKind,
                    out var fechaParseada))
            {
                return fechaParseada;
            }

            error = $"El valor '{valor}' no es una fecha válida.";
            return null;
        }

        if (objetivo.IsInstanceOfType(valor))
        {
            return valor;
        }

        try
        {
            return Convert.ChangeType(valor, objetivo, CultureInfo.InvariantCulture);
        }
        catch (Exception ex) when (ex is FormatException or InvalidCastException or OverflowException)
        {
            error = $"El valor '{valor}' no es válido para el tipo '{objetivo.Name}'.";
            return null;
        }
    }

    private static object? ConvertirNumero(JsonElement elemento, Type objetivo, out string? error)
    {
        error = null;
        try
        {
            if (objetivo == typeof(int))
            {
                return elemento.GetInt32();
            }

            if (objetivo == typeof(long))
            {
                return elemento.GetInt64();
            }

            if (objetivo == typeof(decimal))
            {
                return elemento.GetDecimal();
            }

            if (objetivo == typeof(double))
            {
                return elemento.GetDouble();
            }

            if (objetivo == typeof(float))
            {
                return elemento.GetSingle();
            }
        }
        catch (Exception ex) when (ex is FormatException or InvalidOperationException or OverflowException)
        {
            error = $"El valor '{elemento.GetRawText()}' no es válido para el tipo '{objetivo.Name}'.";
            return null;
        }

        error = $"El valor '{elemento.GetRawText()}' no es válido para el tipo '{objetivo.Name}'.";
        return null;
    }

    private static bool TryLista(object? valor, out List<object?> valores, out string? error)
    {
        valores = [];
        error = null;

        switch (valor)
        {
            case null:
                error = "El operador requiere un arreglo de valores.";
                return false;
            case string:
                error = "El operador requiere un arreglo de valores.";
                return false;
            case JsonElement { ValueKind: JsonValueKind.Array } arreglo:
                valores.AddRange(arreglo.EnumerateArray().Select(elemento => (object?)elemento));
                break;
            case IEnumerable enumerable:
                valores.AddRange(enumerable.Cast<object?>());
                break;
            default:
                error = "El operador requiere un arreglo de valores.";
                return false;
        }

        if (valores.Count == 0)
        {
            error = "El operador requiere al menos un valor.";
            return false;
        }

        return true;
    }

    private static bool AdmiteNulos(Type tipo)
        => !tipo.IsValueType || Nullable.GetUnderlyingType(tipo) is not null;

    private static Expression QuitarConversion(Expression expresion)
        => expresion is UnaryExpression { NodeType: ExpressionType.Convert or ExpressionType.ConvertChecked } unaria
            ? unaria.Operand
            : expresion;

    /// <summary>
    /// Quita lo que SQL Server ignora al comparar con su intercalación (caracteres de control,
    /// pares sustitutos como los emoji y U+FFFD). Si se dejaran, «😀» equivaldría a buscar vacío.
    /// </summary>
    private static string TextoBuscable(string texto)
        => new string(texto.Where(c => !char.IsControl(c) && !char.IsSurrogate(c) && c != '\uFFFD').ToArray()).Trim();

    private static Expression SinAcentos(Expression texto)
        => Expression.Call(
            MetodoCollate,
            Expression.Constant(EF.Functions),
            texto,
            Expression.Constant(IntercalacionBusqueda));

    private static readonly MethodInfo MetodoCollate = typeof(RelationalDbFunctionsExtensions)
        .GetMethod(nameof(RelationalDbFunctionsExtensions.Collate))!
        .MakeGenericMethod(typeof(string));

    private static readonly MethodInfo MetodoContains =
        typeof(string).GetMethod(nameof(string.Contains), [typeof(string)])!;

    private static readonly MethodInfo MetodoStartsWith =
        typeof(string).GetMethod(nameof(string.StartsWith), [typeof(string)])!;

    private sealed record ColumnaConsulta<TEntidad>(
        string Id,
        string Etiqueta,
        string Tipo,
        Expression<Func<TEntidad, object?>> Expresion,
        bool Ordenable,
        bool Filtrable,
        bool Buscable,
        IReadOnlyList<OpcionEsquema>? Opciones);

    private sealed record AgregadoResuelto(ColumnaConsulta<T> Columna, string Fn)
    {
        public string Clave => $"{Columna.Id}:{Fn}";
    }

    private sealed record AccionConsulta<TEntidad>(
        string Id,
        string Etiqueta,
        string Icono,
        string? Permiso,
        Expression<Func<TEntidad, bool>>? Visible,
        string Variante,
        string? Confirmar);

    private sealed class ReemplazoParametro(ParameterExpression original, ParameterExpression reemplazo) : ExpressionVisitor
    {
        protected override Expression VisitParameter(ParameterExpression nodo)
            => nodo == original ? reemplazo : base.VisitParameter(nodo);
    }
}

/// <summary>Valor de filtro que EF manda como parámetro SQL en vez de literal.</summary>
internal sealed class CajaValorConsulta<TValor>(TValor valor)
{
    public readonly TValor Valor = valor;
}
