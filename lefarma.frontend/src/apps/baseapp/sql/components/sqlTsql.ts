import type { CatalogoObjeto, CatalogoSql } from '../types';

export interface DiagnosticoLocal {
  linea: number;
  columnaInicio: number;
  columnaFin: number;
  mensaje: string;
  severidad: 'error' | 'advertencia';
}

export type TipoToken = 'palabra' | 'corchetes' | 'cadena' | 'numero' | 'variable' | 'simbolo' | 'comentario';

export interface TokenSql {
  tipo: TipoToken;
  texto: string;
  inicio: number;
  linea: number;
  columna: number;
  columnaFin: number;
}

export const PALABRAS_RESERVADAS = [
  'SELECT', 'FROM', 'WHERE', 'GROUP', 'BY', 'ORDER', 'HAVING', 'JOIN', 'LEFT', 'RIGHT', 'INNER', 'OUTER', 'FULL', 'CROSS', 'APPLY', 'ON', 'AND', 'OR', 'NOT', 'IN', 'IS', 'NULL', 'LIKE', 'BETWEEN', 'EXISTS', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'AS', 'DISTINCT', 'TOP', 'PERCENT', 'WITH', 'UNION', 'ALL', 'INTERSECT', 'EXCEPT', 'INTO', 'INSERT', 'UPDATE', 'DELETE', 'MERGE', 'VALUES', 'SET', 'CREATE', 'ALTER', 'DROP', 'TABLE', 'VIEW', 'PROCEDURE', 'PROC', 'FUNCTION', 'TRIGGER', 'INDEX', 'DATABASE', 'SCHEMA', 'CONSTRAINT', 'PRIMARY', 'KEY', 'FOREIGN', 'REFERENCES', 'DEFAULT', 'CHECK', 'UNIQUE', 'IDENTITY', 'BEGIN', 'TRANSACTION', 'COMMIT', 'ROLLBACK', 'TRY', 'CATCH', 'THROW', 'RAISERROR', 'EXEC', 'EXECUTE', 'DECLARE', 'CAST', 'CONVERT', 'OVER', 'PARTITION', 'OFFSET', 'FETCH', 'NEXT', 'ROWS', 'ONLY', 'OPTION', 'MATCHED', 'SOURCE', 'TARGET', 'OUTPUT', 'DELETED', 'INSERTED', 'ASC', 'DESC', 'USE', 'GO', 'IF', 'ELSE', 'WHILE', 'RETURN', 'BREAK', 'CONTINUE', 'PRINT', 'GRANT', 'REVOKE', 'DENY', 'RECONFIGURE', 'KILL', 'BACKUP', 'RESTORE', 'TRUNCATE', 'OPEN', 'CLOSE', 'CURSOR', 'TEMPORARY', 'UNPIVOT', 'PIVOT', 'TABLESAMPLE', 'LITERAL', 'NOLOCK', 'READCOMMITTED', 'SNAPSHOT', 'HOLDLOCK', 'UPDLOCK', 'XLOCK', 'TABLOCK', 'ROWLOCK', 'PAGLOCK', 'NOWAIT', 'FORCESEEK', 'LOOP', 'HASH', 'MERGEJOIN', 'REPLICATE', 'MAXDOP', 'MAXRECURSION', 'CTE', 'RECURSIVE', 'MATERIALIZED', 'SEQUENCE', 'SYNONYM', 'TYPE', 'XML', 'JSON', 'FOR', 'OPENJSON', 'STRING_SPLIT', 'CASCADE', 'ACTION', 'NO',
];

export const FUNCIONES_TSQL = [
  'GETDATE', 'GETUTCDATE', 'SYSDATETIME', 'SYSUTCDATETIME', 'SYSDATETIMEOFFSET', 'DATEADD', 'DATEDIFF', 'DATEDIFF_BIG', 'DATEPART', 'DATENAME', 'DATEFROMPARTS', 'DATETIMEFROMPARTS', 'EOMONTH', 'ISDATE', 'YEAR', 'MONTH', 'DAY', 'HOUR', 'MINUTE', 'SECOND', 'CAST', 'TRY_CAST', 'CONVERT', 'TRY_CONVERT', 'COALESCE', 'IIF', 'NULLIF', 'ISNULL', 'ISNUMERIC', 'NEWID', 'NEWSEQUENTIALID', 'RAND', 'ABS', 'ROUND', 'FLOOR', 'CEILING', 'POWER', 'SQRT', 'EXP', 'LOG', 'LOG10', 'SIGN', 'MOD', 'COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'STDEV', 'STDEVP', 'VAR', 'VARP', 'CHECKSUM', 'BINARY_CHECKSUM', 'LEN', 'DATALENGTH', 'LTRIM', 'RTRIM', 'TRIM', 'UPPER', 'LOWER', 'SUBSTRING', 'CHARINDEX', 'PATINDEX', 'REPLACE', 'REPLICATE', 'REVERSE', 'SPACE', 'STRING_AGG', 'STRING_SPLIT', 'CONCAT', 'CONCAT_WS', 'FORMAT', 'FORMATMESSAGE', 'LEFT', 'RIGHT', 'UNICODE', 'NCHAR', 'CHAR', 'ASCII', 'OBJECT_ID', 'OBJECT_SCHEMA_NAME', 'OBJECT_NAME', 'OBJECT_DEFINITION', 'SCHEMA_ID', 'SCHEMA_NAME', 'DB_ID', 'DB_NAME', 'SUSER_ID', 'SUSER_SNAME', 'USER_ID', 'USER_NAME', 'ORIGINAL_LOGIN', 'SESSION_USER', 'SYSTEM_USER', 'CURRENT_USER', '@@ROWCOUNT', 'ROW_NUMBER', 'RANK', 'DENSE_RANK', 'NTILE', 'LAG', 'LEAD', 'FIRST_VALUE', 'LAST_VALUE', 'PIVOT', 'APPROX_COUNT_DISTINCT', 'STRING_ESCAPE', 'OPENJSON', 'ISJSON', 'JSON_VALUE', 'JSON_QUERY', 'JSON_MODIFY', 'TRY_PARSE', 'PARSE', 'GENERATE_SERIES', 'ERROR_MESSAGE', 'ERROR_LINE', 'ERROR_NUMBER', 'ERROR_PROCEDURE', 'ERROR_SEVERITY', 'ERROR_STATE', 'XACT_STATE', 'TRANCOUNT', 'IDENT_CURRENT', 'SCOPE_IDENTITY', 'IDENTITY', 'QUOTENAME', 'PARSENAME', 'COL_LENGTH', 'COLUMNPROPERTY', 'TYPEPROPERTY', 'TYPE_NAME', 'CURRENT_TIMESTAMP', 'GET_TRANSACTION_PARAMETER', 'TEXTSIZE', 'HOST_ID', 'HOST_NAME', 'APP_NAME', 'SESSIONPROPERTY', 'CONTEXT_INFO', 'MIN_ACTIVE_ROWVERSION', '@@IDENTITY', '@@VERSION', 'SERVERPROPERTY',
];

const CONJUNTO_RESERVADAS = new Set(PALABRAS_RESERVADAS.map((palabra) => palabra.toUpperCase()));
const CONJUNTO_FUNCIONES = new Set(FUNCIONES_TSQL.map((fn) => fn.toUpperCase()));
const TABLAS_FUNCION_CONOCIDAS = new Set(['STRING_SPLIT', 'OPENJSON', 'SYS', 'GENERATE_SERIES']);
const DETENER_ALIAS = new Set([
  'WHERE', 'GROUP', 'ORDER', 'HAVING', 'JOIN', 'LEFT', 'RIGHT', 'INNER', 'OUTER', 'FULL', 'CROSS', 'APPLY', 'ON', 'UNION', 'INTERSECT', 'EXCEPT', 'INTO', 'VALUES', 'SET', 'WHEN', 'THEN', 'ELSE', 'END', 'SELECT', 'FROM', 'WITH', 'OPTION', 'FOR', 'FETCH', 'OFFSET', 'OUTPUT', 'RETURNING',
]);

export function nombreDeToken(token: TokenSql): string {
  if (token.tipo === 'corchetes') {
    return token.texto.slice(1, -1).replace(/\]\]/g, ']');
  }
  return token.texto;
}

export function esPalabra(token: TokenSql | undefined, ...palabras: string[]): boolean {
  return !!token && token.tipo === 'palabra' && palabras.includes(token.texto.toUpperCase());
}

export function tokenizar(sql: string): { tokens: TokenSql[]; errores: DiagnosticoLocal[] } {
  const tokens: TokenSql[] = [];
  const errores: DiagnosticoLocal[] = [];
  let i = 0;
  let linea = 1;
  let columna = 1;

  const avanzar = (cantidad: number) => {
    for (let k = 0; k < cantidad && i < sql.length; k += 1) {
      if (sql[i] === '\n') {
        linea += 1;
        columna = 1;
      } else {
        columna += 1;
      }
      i += 1;
    }
  };

  while (i < sql.length) {
    const c = sql[i];
    const inicio = i;
    const lineaInicio = linea;
    const columnaInicio = columna;

    if (c === '-' && sql[i + 1] === '-') {
      while (i < sql.length && sql[i] !== '\n') avanzar(1);
      tokens.push({ tipo: 'comentario', texto: sql.slice(inicio, i), inicio, linea: lineaInicio, columna: columnaInicio, columnaFin: columna });
      continue;
    }

    if (c === '/' && sql[i + 1] === '*') {
      avanzar(2);
      let cerrado = false;
      while (i < sql.length) {
        if (sql[i] === '*' && sql[i + 1] === '/') {
          avanzar(2);
          cerrado = true;
          break;
        }
        avanzar(1);
      }
      if (!cerrado) {
        errores.push({ linea: lineaInicio, columnaInicio, columnaFin: columnaInicio + 2, mensaje: 'Comentario de bloque sin cerrar.', severidad: 'error' });
      }
      tokens.push({ tipo: 'comentario', texto: sql.slice(inicio, i), inicio, linea: lineaInicio, columna: columnaInicio, columnaFin: columna });
      continue;
    }

    if (c === "'" || ((c === 'N' || c === 'n') && sql[i + 1] === "'")) {
      if (c !== "'") avanzar(1);
      avanzar(1);
      let cerrado = false;
      while (i < sql.length) {
        if (sql[i] === "'") {
          if (sql[i + 1] === "'") {
            avanzar(2);
            continue;
          }
          avanzar(1);
          cerrado = true;
          break;
        }
        avanzar(1);
      }
      if (!cerrado) {
        errores.push({ linea: lineaInicio, columnaInicio, columnaFin: columnaInicio + 1, mensaje: 'Cadena de texto sin cerrar.', severidad: 'error' });
      }
      tokens.push({ tipo: 'cadena', texto: sql.slice(inicio, i), inicio, linea: lineaInicio, columna: columnaInicio, columnaFin: columna });
      continue;
    }

    if (c === '[') {
      avanzar(1);
      let cerrado = false;
      while (i < sql.length) {
        if (sql[i] === ']') {
          if (sql[i + 1] === ']') {
            avanzar(2);
            continue;
          }
          avanzar(1);
          cerrado = true;
          break;
        }
        avanzar(1);
      }
      if (!cerrado) {
        errores.push({ linea: lineaInicio, columnaInicio, columnaFin: columnaInicio + 1, mensaje: 'Identificador entre corchetes sin cerrar.', severidad: 'error' });
      }
      tokens.push({ tipo: 'corchetes', texto: sql.slice(inicio, i), inicio, linea: lineaInicio, columna: columnaInicio, columnaFin: columna });
      continue;
    }

    if (c === '@') {
      avanzar(1);
      while (i < sql.length && /[\p{L}0-9_$]/u.test(sql[i])) avanzar(1);
      tokens.push({ tipo: 'variable', texto: sql.slice(inicio, i), inicio, linea: lineaInicio, columna: columnaInicio, columnaFin: columna });
      continue;
    }

    if (c === '#') {
      avanzar(1);
      while (i < sql.length && /[\p{L}0-9_$]/u.test(sql[i])) avanzar(1);
      tokens.push({ tipo: 'palabra', texto: sql.slice(inicio, i), inicio, linea: lineaInicio, columna: columnaInicio, columnaFin: columna });
      continue;
    }

    if (/[\p{L}_]/u.test(c)) {
      while (i < sql.length && /[\p{L}0-9_$]/u.test(sql[i])) avanzar(1);
      tokens.push({ tipo: 'palabra', texto: sql.slice(inicio, i), inicio, linea: lineaInicio, columna: columnaInicio, columnaFin: columna });
      continue;
    }

    if (/[0-9]/.test(c)) {
      while (i < sql.length && /[0-9.]/.test(sql[i])) avanzar(1);
      tokens.push({ tipo: 'numero', texto: sql.slice(inicio, i), inicio, linea: lineaInicio, columna: columnaInicio, columnaFin: columna });
      continue;
    }

    if (/\s/.test(c)) {
      avanzar(1);
      continue;
    }

    avanzar(1);
    tokens.push({ tipo: 'simbolo', texto: c, inicio, linea: lineaInicio, columna: columnaInicio, columnaFin: columna });
  }

  return { tokens, errores };
}

function distancia(a: string, b: string): number {
  const anterior: number[] = Array.from({ length: b.length + 1 }, (_, indice) => indice);
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = anterior[0];
    anterior[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const temporal = anterior[j];
      const costo = a[i - 1] === b[j - 1] ? 0 : 1;
      anterior[j] = Math.min(anterior[j] + 1, anterior[j - 1] + 1, diagonal + costo);
      diagonal = temporal;
    }
  }
  return anterior[b.length];
}

const CANDIDATAS_ERROR = PALABRAS_RESERVADAS.filter((palabra) => palabra.length >= 3 && !palabra.includes('_'));

export function analizarSql(sql: string, catalogo: CatalogoSql | null, baseDatos?: string | null): DiagnosticoLocal[] {
  const { tokens: todos, errores } = tokenizar(sql);
  const salida: DiagnosticoLocal[] = [...errores];
  const tokens = todos.filter((token) => token.tipo !== 'comentario');
  if (tokens.length === 0) return salida;

  const pila: TokenSql[] = [];
  for (const token of tokens) {
    if (token.tipo === 'simbolo' && token.texto === '(') pila.push(token);
    if (token.tipo === 'simbolo' && token.texto === ')') {
      if (pila.length === 0) {
        salida.push({ linea: token.linea, columnaInicio: token.columna, columnaFin: token.columnaFin, mensaje: 'Paréntesis de cierre sin apertura.', severidad: 'error' });
      } else {
        pila.pop();
      }
    }
  }
  for (const token of pila) {
    salida.push({ linea: token.linea, columnaInicio: token.columna, columnaFin: token.columnaFin, mensaje: 'Falta cerrar este paréntesis.', severidad: 'error' });
  }

  const ctes = new Set<string>();
  const temporales = new Set<string>();
  const variables = new Set<string>();
  const aliasDefinidos = new Set<string>();

  for (let indice = 0; indice < tokens.length; indice += 1) {
    const token = tokens[indice];
    if (token.tipo === 'palabra' && token.texto.startsWith('#')) temporales.add(token.texto.toLowerCase());
    if (token.tipo === 'variable') variables.add(token.texto.toLowerCase());
    if (esPalabra(token, 'WITH') && (tokens[indice + 1]?.tipo === 'palabra' || tokens[indice + 1]?.tipo === 'corchetes')) {
      ctes.add(nombreDeToken(tokens[indice + 1]).toLowerCase());
    }
    if (esPalabra(token, 'AS')) {
      const siguiente = tokens[indice + 1];
      if (siguiente && (siguiente.tipo === 'palabra' || siguiente.tipo === 'corchetes')) {
        aliasDefinidos.add(nombreDeToken(siguiente).toLowerCase());
        if (tokens[indice + 2]?.texto === '(' && tokens[indice - 1]?.texto === ',') {
          ctes.add(nombreDeToken(tokens[indice - 1]).toLowerCase());
        }
      }
    }
  }

  let objetosPorNombre: Map<string, CatalogoObjeto[]> | null = null;
  let objetoPorClave: Map<string, CatalogoObjeto> | null = null;
  let esquemasCatalogo: Set<string> | null = null;
  let columnasPorObjeto: Map<string, Set<string>> | null = null;
  let identificadoresCatalogo: Set<string> | null = null;

  if (catalogo) {
    objetosPorNombre = new Map();
    objetoPorClave = new Map();
    columnasPorObjeto = new Map();
    identificadoresCatalogo = new Set();
    esquemasCatalogo = new Set(catalogo.esquemas.map((esquema) => esquema.toLowerCase()));
    for (const objeto of catalogo.objetos) {
      esquemasCatalogo.add(objeto.esquema.toLowerCase());
      identificadoresCatalogo.add(objeto.nombre.toLowerCase());
      const clave = `${objeto.esquema.toLowerCase()}.${objeto.nombre.toLowerCase()}`;
      objetoPorClave.set(clave, objeto);
      const lista = objetosPorNombre.get(objeto.nombre.toLowerCase()) ?? [];
      lista.push(objeto);
      objetosPorNombre.set(objeto.nombre.toLowerCase(), lista);
      columnasPorObjeto.set(clave, new Set(objeto.columnas.map((columna) => columna.nombre.toLowerCase())));
      for (const columna of objeto.columnas) identificadoresCatalogo.add(columna.nombre.toLowerCase());
    }
  }

  const buscarObjeto = (esquema: string | null, nombre: string): CatalogoObjeto | null => {
    if (!objetoPorClave || !objetosPorNombre) return null;
    const nombreMin = nombre.toLowerCase();
    if (esquema) {
      return objetoPorClave.get(`${esquema.toLowerCase()}.${nombreMin}`) ?? null;
    }
    const lista = objetosPorNombre.get(nombreMin);
    return lista && lista.length > 0 ? lista[0] : null;
  };

  const aliasMapa = new Map<string, CatalogoObjeto | null>();

  const leerCadenaCalificada = (inicio: number): { partes: TokenSql[]; fin: number } => {
    const partes: TokenSql[] = [];
    let indice = inicio;
    while (
      tokens[indice] &&
      (tokens[indice].tipo === 'palabra' || tokens[indice].tipo === 'corchetes') &&
      (partes.length === 0 || tokens[indice - 1]?.texto === '.')
    ) {
      partes.push(tokens[indice]);
      indice += 1;
      if (tokens[indice]?.texto !== '.') break;
      indice += 1;
      if (partes.length >= 4) break;
    }
    return { partes, fin: indice };
  };

  for (let indice = 0; indice < tokens.length; indice += 1) {
    const token = tokens[indice];
    if (!esPalabra(token, 'FROM', 'JOIN', 'INTO', 'UPDATE', 'TABLE', 'EXEC', 'EXECUTE', 'APPLY')) continue;
    const siguiente = tokens[indice + 1];
    if (esPalabra(token, 'UPDATE') && esPalabra(siguiente, 'CASCADE', 'SET', 'NO')) continue;
    if (!siguiente || siguiente.texto === '(' || siguiente.tipo === 'variable') continue;
    if (siguiente.tipo !== 'palabra' && siguiente.tipo !== 'corchetes') continue;
    if (siguiente.texto.startsWith('#')) continue;

    const { partes, fin } = leerCadenaCalificada(indice + 1);
    if (partes.length === 0) continue;

    let esquema: string | null = null;
    let nombreToken: TokenSql;
    let omitirRevision = false;

    if (partes.length >= 4) {
      const base = nombreDeToken(partes[0]);
      esquema = nombreDeToken(partes[1]);
      nombreToken = partes[2];
      if (baseDatos && base.toLowerCase() !== baseDatos.toLowerCase()) omitirRevision = true;
    } else if (partes.length === 3) {
      const posibleBase = nombreDeToken(partes[0]);
      const posibleEsquema = nombreDeToken(partes[1]);
      if (baseDatos && posibleBase.toLowerCase() === baseDatos.toLowerCase()) {
        esquema = posibleEsquema;
        nombreToken = partes[2];
      } else if (baseDatos && !esquemasCatalogo?.has(posibleBase.toLowerCase())) {
        omitirRevision = true;
        esquema = posibleEsquema;
        nombreToken = partes[2];
      } else {
        esquema = posibleBase;
        nombreToken = partes[2];
      }
    } else if (partes.length === 2) {
      esquema = nombreDeToken(partes[0]);
      nombreToken = partes[1];
    } else {
      nombreToken = partes[0];
    }

    const nombre = nombreDeToken(nombreToken);
    if (ctes.has(nombre.toLowerCase())) continue;
    if (TABLAS_FUNCION_CONOCIDAS.has(nombre.toUpperCase())) continue;

    let objeto: CatalogoObjeto | null = null;
    if (catalogo && !omitirRevision) {
      if (esquema && esquemasCatalogo && !esquemasCatalogo.has(esquema.toLowerCase()) && !['sys', 'information_schema'].includes(esquema.toLowerCase())) {
        const tokenEsquema = partes[partes.length - 2];
        salida.push({
          linea: tokenEsquema.linea,
          columnaInicio: tokenEsquema.columna,
          columnaFin: tokenEsquema.columnaFin,
          mensaje: `El esquema '${esquema}' no existe en la base ${catalogo.baseDatos}.`,
          severidad: 'advertencia',
        });
      } else {
        objeto = buscarObjeto(esquema, nombre);
        if (!objeto) {
          salida.push({
            linea: nombreToken.linea,
            columnaInicio: nombreToken.columna,
            columnaFin: nombreToken.columnaFin,
            mensaje: `El objeto '${esquema ? `${esquema}.` : ''}${nombre}' no existe en la base ${catalogo.baseDatos}.`,
            severidad: 'advertencia',
          });
        }
      }
    }

    aliasMapa.set(nombre.toLowerCase(), objeto);
    let cursor = fin;
    if (esPalabra(tokens[cursor], 'AS')) cursor += 1;
    const tokenAlias = tokens[cursor];
    if (
      tokenAlias &&
      (tokenAlias.tipo === 'palabra' || tokenAlias.tipo === 'corchetes') &&
      !DETENER_ALIAS.has(tokenAlias.texto.toUpperCase()) &&
      !CONJUNTO_RESERVADAS.has(tokenAlias.texto.toUpperCase())
    ) {
      aliasMapa.set(nombreDeToken(tokenAlias).toLowerCase(), objeto);
      aliasDefinidos.add(nombreDeToken(tokenAlias).toLowerCase());
    }
  }

  for (let indice = 0; indice < tokens.length; indice += 1) {
    const token = tokens[indice];
    if (token.tipo !== 'palabra' && token.tipo !== 'corchetes') continue;
    if (tokens[indice - 1]?.texto === '.' && tokens[indice - 2]?.texto !== '.') {
      continue;
    }

    const cadena = leerCadenaCalificada(indice);
    if (cadena.partes.length < 2) continue;

    const partes = cadena.partes;
    if (partes.length === 2) {
      const cabeza = nombreDeToken(partes[0]).toLowerCase();
      if (!aliasMapa.has(cabeza)) continue;
      const objeto = aliasMapa.get(cabeza) ?? null;
      if (!objeto || !columnasPorObjeto) continue;
      const columna = nombreDeToken(partes[1]);
      if (columna === '*') continue;
      const conjunto = columnasPorObjeto.get(`${objeto.esquema.toLowerCase()}.${objeto.nombre.toLowerCase()}`);
      if (conjunto && !conjunto.has(columna.toLowerCase())) {
        salida.push({
          linea: partes[1].linea,
          columnaInicio: partes[1].columna,
          columnaFin: partes[1].columnaFin,
          mensaje: `La columna '${columna}' no existe en ${objeto.esquema}.${objeto.nombre}.`,
          severidad: 'advertencia',
        });
      }
      indice += 2;
    } else if (partes.length === 3 || partes.length === 4) {
      let esquema: string;
      let tabla: string;
      let columnaToken: TokenSql;
      if (partes.length === 4) {
        const base = nombreDeToken(partes[0]);
        if (baseDatos && base.toLowerCase() !== baseDatos.toLowerCase()) continue;
        esquema = nombreDeToken(partes[1]);
        tabla = nombreDeToken(partes[2]);
        columnaToken = partes[3];
      } else {
        esquema = nombreDeToken(partes[0]);
        tabla = nombreDeToken(partes[1]);
        columnaToken = partes[2];
      }
      const objeto = buscarObjeto(esquema, tabla);
      if (!objeto || !columnasPorObjeto) continue;
      const columna = nombreDeToken(columnaToken);
      const conjunto = columnasPorObjeto.get(`${objeto.esquema.toLowerCase()}.${objeto.nombre.toLowerCase()}`);
      if (conjunto && !conjunto.has(columna.toLowerCase())) {
        salida.push({
          linea: columnaToken.linea,
          columnaInicio: columnaToken.columna,
          columnaFin: columnaToken.columnaFin,
          mensaje: `La columna '${columna}' no existe en ${objeto.esquema}.${objeto.nombre}.`,
          severidad: 'advertencia',
        });
      }
      indice += partes.length * 2 - 1;
    }
  }

  for (let indice = 0; indice < tokens.length; indice += 1) {
    const token = tokens[indice];
    if (token.tipo !== 'palabra') continue;
    const texto = token.texto;
    if (texto.startsWith('#') || texto.startsWith('@')) continue;
    const mayusculas = texto.toUpperCase();
    if (CONJUNTO_RESERVADAS.has(mayusculas) || CONJUNTO_FUNCIONES.has(mayusculas)) continue;
    if (ctes.has(texto.toLowerCase()) || temporales.has(texto.toLowerCase()) || aliasDefinidos.has(texto.toLowerCase()) || aliasMapa.has(texto.toLowerCase())) continue;
    if (identificadoresCatalogo?.has(texto.toLowerCase())) continue;
    const anterior = tokens[indice - 1];
    const siguiente = tokens[indice + 1];
    if (anterior?.texto === '.' || siguiente?.texto === '.') continue;
    if (esPalabra(anterior, 'FROM', 'JOIN', 'INTO', 'UPDATE', 'TABLE', 'EXEC', 'EXECUTE', 'USE', 'AS', 'DATABASE', 'SCHEMA')) continue;
    if (siguiente?.texto === '(' && CONJUNTO_FUNCIONES.has(mayusculas)) continue;
    if (!/[\p{L}]/u.test(texto) || texto.length < 3) continue;

    const limite = texto.length <= 5 ? 1 : 2;
    let mejor: string | null = null;
    let mejorDistancia = Number.MAX_SAFE_INTEGER;
    for (const candidata of CANDIDATAS_ERROR) {
      if (Math.abs(candidata.length - mayusculas.length) > 2) continue;
      const distanciaActual = distancia(mayusculas, candidata);
      if (distanciaActual < mejorDistancia) {
        mejorDistancia = distanciaActual;
        mejor = candidata;
        if (distanciaActual === 1) break;
      }
    }

    if (mejor && mejorDistancia <= limite) {
      salida.push({
        linea: token.linea,
        columnaInicio: token.columna,
        columnaFin: token.columnaFin,
        mensaje: `¿Quisiste decir ${mejor}?`,
        severidad: 'error',
      });
    }
  }

  return salida.sort((a, b) => a.linea - b.linea || a.columnaInicio - b.columnaInicio);
}

export interface SentenciaSql {
  texto: string;
  inicio: number;
}

export function dividirSentencias(sql: string): SentenciaSql[] {
  const { tokens } = tokenizar(sql);
  const cortes = new Set<number>();
  const lineasGo = Array.from(sql.matchAll(/^[ \t]*GO[ \t]*\r?$/gim));
  for (const coincidencia of lineasGo) {
    if (typeof coincidencia.index === 'number') cortes.add(coincidencia.index);
  }
  let profundidad = 0;
  for (const token of tokens) {
    if (token.tipo === 'simbolo' && token.texto === '(') profundidad += 1;
    if (token.tipo === 'simbolo' && token.texto === ')') profundidad = Math.max(0, profundidad - 1);
    if (token.tipo === 'simbolo' && token.texto === ';' && profundidad === 0) cortes.add(token.inicio + 1);
  }
  const limites = [0, ...Array.from(cortes).sort((a, b) => a - b), sql.length];
  const sentencias: SentenciaSql[] = [];
  for (let indice = 0; indice < limites.length - 1; indice += 1) {
    const inicio = limites[indice];
    const fin = limites[indice + 1];
    const texto = sql.slice(inicio, fin).trim();
    if (texto.length > 0) sentencias.push({ texto, inicio });
  }
  return sentencias;
}

export function esConsultaLectura(sql: string): boolean {
  const { tokens } = tokenizar(sql);
  const primero = tokens.find((token) => token.tipo !== 'comentario');
  return !!primero && primero.tipo === 'palabra' && (primero.texto.toUpperCase() === 'SELECT' || primero.texto.toUpperCase() === 'WITH');
}

export function quitarLineasGo(sql: string): string {
  return sql.replace(/^[ \t]*GO[ \t]*\r?$/gim, '');
}

export function moverComentariosAlFinal(sql: string): string {
  const comentarios: string[] = [];
  let indice = 0;
  while (indice < sql.length) {
    const caracter = sql[indice];
    if (/\s/.test(caracter)) {
      indice += 1;
      continue;
    }
    if (caracter === '-' && sql[indice + 1] === '-') {
      const finLinea = sql.indexOf('\n', indice);
      const fin = finLinea === -1 ? sql.length : finLinea + 1;
      comentarios.push(sql.slice(indice, fin).trimEnd());
      indice = fin;
      continue;
    }
    if (caracter === '/' && sql[indice + 1] === '*') {
      const finBloque = sql.indexOf('*/', indice + 2);
      const fin = finBloque === -1 ? sql.length : finBloque + 2;
      comentarios.push(sql.slice(indice, fin));
      indice = fin;
      continue;
    }
    break;
  }

  if (comentarios.length === 0) return sql;
  const cuerpo = sql.slice(indice).trim();
  if (!cuerpo) return sql;
  return `${cuerpo}\n\n${comentarios.join('\n')}`;
}

export function sentenciaConCursor(sql: string, posicion: number): string {
  const sentencias = dividirSentencias(sql);
  if (sentencias.length <= 1) return sql.trim();
  const encontrada = sentencias.find((sentencia) => posicion >= sentencia.inicio && posicion <= sentencia.inicio + sentencia.texto.length + 1);
  return (encontrada ?? sentencias[0]).texto;
}
