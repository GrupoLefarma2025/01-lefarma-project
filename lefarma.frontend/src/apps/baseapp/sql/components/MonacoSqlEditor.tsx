import { useEffect, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import * as monaco from 'monaco-editor';
import editorWorker from 'monaco-editor/editor/editor.worker?worker';
import { format } from 'sql-formatter';
import { validarSintaxis } from '../services/sqlApi';
import type { CatalogoObjeto, CatalogoSql, DiagnosticoSql } from '../types';
import {
  FUNCIONES_TSQL,
  PALABRAS_RESERVADAS,
  analizarSql,
  esPalabra,
  nombreDeToken,
  tokenizar,
} from './sqlTsql';
import type { DiagnosticoLocal } from './sqlTsql';

export interface ApiEditorSql {
  insertar: (texto: string) => void;
  irALinea: (linea: number) => void;
  formatear: () => boolean;
  enfocar: () => void;
}

interface MonacoSqlEditorProps {
  valor: string;
  onCambio: (valor: string) => void;
  catalogo: CatalogoSql | null;
  bases: string[];
  baseDatos: string | null;
  idConexion: number | null;
  temaOscuro: boolean;
  validarTick: number;
  onEjecutar: (seleccion: string | null, posicionCursor: number) => void;
  apiRef: MutableRefObject<ApiEditorSql | null>;
}

const entorno = self as unknown as {
  MonacoEnvironment?: { getWorker: (id: string, label: string) => Worker };
};
if (!entorno.MonacoEnvironment) {
  entorno.MonacoEnvironment = {
    getWorker: () => new editorWorker(),
  };
}

let catalogoVigente: CatalogoSql | null = null;
let basesVigentes: string[] = [];
let proveedoresRegistrados = false;

function entreCorchetesSiNecesario(parte: string): string {
  return /[^A-Za-z0-9_$]/.test(parte) ? `[${parte.replace(/\]]/g, ']]')}]` : parte;
}

function calificado(esquema: string, nombre: string): string {
  return `${entreCorchetesSiNecesario(esquema)}.${entreCorchetesSiNecesario(nombre)}`;
}

function mapaAliasDesdeSql(sql: string): Map<string, CatalogoObjeto | null> {
  const mapa = new Map<string, CatalogoObjeto | null>();
  if (!catalogoVigente) return mapa;
  const { tokens } = tokenizar(sql);
  const sinComentarios = tokens.filter((token) => token.tipo !== 'comentario');
  const porClave = new Map<string, CatalogoObjeto>();
  const porNombre = new Map<string, CatalogoObjeto>();
  for (const objeto of catalogoVigente.objetos) {
    porClave.set(`${objeto.esquema.toLowerCase()}.${objeto.nombre.toLowerCase()}`, objeto);
    if (!porNombre.has(objeto.nombre.toLowerCase())) porNombre.set(objeto.nombre.toLowerCase(), objeto);
  }

  for (let indice = 0; indice < sinComentarios.length; indice += 1) {
    const token = sinComentarios[indice];
    if (!esPalabra(token, 'FROM', 'JOIN', 'UPDATE', 'INTO', 'TABLE')) continue;
    const partes: string[] = [];
    let cursor = indice + 1;
    while (sinComentarios[cursor] && (sinComentarios[cursor].tipo === 'palabra' || sinComentarios[cursor].tipo === 'corchetes')) {
      partes.push(nombreDeToken(sinComentarios[cursor]));
      cursor += 1;
      if (sinComentarios[cursor]?.texto !== '.') break;
      cursor += 1;
      if (partes.length >= 3) break;
    }
    if (partes.length === 0) continue;
    const nombre = partes[partes.length - 1];
    let objeto: CatalogoObjeto | null = null;
    if (partes.length >= 2) {
      objeto = porClave.get(`${partes[partes.length - 2].toLowerCase()}.${nombre.toLowerCase()}`) ?? null;
    }
    if (!objeto) objeto = porNombre.get(nombre.toLowerCase()) ?? null;
    mapa.set(nombre.toLowerCase(), objeto);
    if (esPalabra(sinComentarios[cursor], 'AS')) cursor += 1;
    const alias = sinComentarios[cursor];
    if (alias && (alias.tipo === 'palabra' || alias.tipo === 'corchetes')) {
      mapa.set(nombreDeToken(alias).toLowerCase(), objeto);
    }
  }
  return mapa;
}

function objetosDeEsquema(esquema: string): CatalogoObjeto[] {
  if (!catalogoVigente) return [];
  return catalogoVigente.objetos.filter((objeto) => objeto.esquema.toLowerCase() === esquema.toLowerCase());
}

function buscarObjeto(esquema: string | null, nombre: string): CatalogoObjeto | null {
  if (!catalogoVigente) return null;
  if (esquema) {
    const encontrado = catalogoVigente.objetos.find(
      (objeto) => objeto.esquema.toLowerCase() === esquema.toLowerCase() && objeto.nombre.toLowerCase() === nombre.toLowerCase(),
    );
    if (encontrado) return encontrado;
  }
  return catalogoVigente.objetos.find((objeto) => objeto.nombre.toLowerCase() === nombre.toLowerCase()) ?? null;
}

function asegurarProveedores(): void {
  if (proveedoresRegistrados) return;
  proveedoresRegistrados = true;
  const Kind = monaco.languages.CompletionItemKind;
  const InsertRule = monaco.languages.CompletionItemInsertTextRule;

  const tipoAEntrada = (objeto: CatalogoObjeto) => {
    switch (objeto.tipo) {
      case 'vista':
        return Kind.Interface;
      case 'procedimiento':
        return Kind.Method;
      case 'función':
        return Kind.Function;
      case 'disparador':
        return Kind.Event;
      case 'sinónimo':
        return Kind.Reference;
      case 'secuencia':
        return Kind.Variable;
      default:
        return Kind.Class;
    }
  };

  monaco.languages.registerCompletionItemProvider('sql', {
    triggerCharacters: ['.', ' ', '(', ','],
    provideCompletionItems: (modelo, posicion) => {
      const palabra = modelo.getWordUntilPosition(posicion);
      const rango = new monaco.Range(posicion.lineNumber, palabra.startColumn, posicion.lineNumber, palabra.endColumn);
      const lineaTexto = modelo.getLineContent(posicion.lineNumber);
      const antesEnLinea = lineaTexto.slice(0, posicion.column - 1);
      const fragmento = antesEnLinea.slice(palabra.startColumn - 1);
      const prefijo = antesEnLinea.slice(0, antesEnLinea.length - fragmento.length).trimEnd();
      const textoCompleto = modelo.getValue();
      const suggestions: monaco.languages.CompletionItem[] = [];

      const agregar = (
        etiqueta: string,
        tipo: monaco.languages.CompletionItemKind,
        insertar: string,
        detalle?: string,
        documentacion?: string,
        comoSnippet = false,
      ) => {
        suggestions.push({
          label: etiqueta,
          kind: tipo,
          insertText: insertar,
          range: rango,
          detail: detalle,
          documentation: documentacion,
          insertTextRules: comoSnippet ? InsertRule.InsertAsSnippet : undefined,
        });
      };

      if (prefijo.endsWith('.')) {
        const cadenaTexto = prefijo.slice(0, -1);
        const corte = Math.max(cadenaTexto.lastIndexOf(' '), cadenaTexto.lastIndexOf('('), cadenaTexto.lastIndexOf(','), cadenaTexto.lastIndexOf(';'), cadenaTexto.lastIndexOf('='));
        const cadena = (corte >= 0 ? cadenaTexto.slice(corte + 1) : cadenaTexto).trim();
        const partes = cadena.split('.').map((parte) => parte.replace(/^\[/, '').replace(/\]$/, ''));
        const ultimo = partes[partes.length - 1] ?? '';

        if (partes.length === 1) {
          const mapa = mapaAliasDesdeSql(textoCompleto);
          const porAlias = mapa.get(ultimo.toLowerCase());
          if (porAlias) {
            agregar('*', Kind.Field, '*', `${porAlias.esquema}.${porAlias.nombre}`);
            for (const columna of porAlias.columnas) {
              agregar(columna.nombre, Kind.Field, entreCorchetesSiNecesario(columna.nombre), columna.tipo);
            }
            return { suggestions, incomplete: true };
          }
          const deEsquema = objetosDeEsquema(ultimo);
          if (deEsquema.length > 0) {
            for (const objeto of deEsquema) {
              agregar(objeto.nombre, tipoAEntrada(objeto), entreCorchetesSiNecesario(objeto.nombre), objeto.tipo);
            }
            return { suggestions, incomplete: true };
          }
          if (basesVigentes.some((base) => base.toLowerCase() === ultimo.toLowerCase())) {
            for (const esquema of catalogoVigente?.esquemas ?? []) {
              agregar(esquema, Kind.Module, `${entreCorchetesSiNecesario(esquema)}.`, 'Esquema');
            }
            return { suggestions, incomplete: true };
          }
        } else if (partes.length === 2) {
          const objeto = buscarObjeto(partes[0], partes[1]);
          if (objeto) {
            agregar('*', Kind.Field, '*', `${objeto.esquema}.${objeto.nombre}`);
            for (const columna of objeto.columnas) {
              agregar(columna.nombre, Kind.Field, entreCorchetesSiNecesario(columna.nombre), columna.tipo);
            }
            return { suggestions, incomplete: true };
          }
          const deEsquema = objetosDeEsquema(partes[1]);
          if (catalogoVigente && basesVigentes.some((base) => base.toLowerCase() === partes[0].toLowerCase())) {
            for (const objeto of deEsquema) {
              agregar(objeto.nombre, tipoAEntrada(objeto), entreCorchetesSiNecesario(objeto.nombre), objeto.tipo);
            }
            return { suggestions, incomplete: true };
          }
        } else if (partes.length === 3) {
          const objeto = buscarObjeto(partes[1], partes[2]);
          if (objeto) {
            for (const columna of objeto.columnas) {
              agregar(columna.nombre, Kind.Field, entreCorchetesSiNecesario(columna.nombre), columna.tipo);
            }
            return { suggestions, incomplete: true };
          }
        }
        return { suggestions, incomplete: true };
      }

      const antesCursor = textoCompleto.slice(0, modelo.getOffsetAt(posicion));
      const coincidenciaExec = /(?:EXEC|EXECUTE)\s+(?:\[?([\p{L}0-9_]+)\]?\.)?(?:\[?([\p{L}0-9_]+)\]?)\s+$/iu.exec(antesCursor);
      if (coincidenciaExec) {
        const objeto = buscarObjeto(coincidenciaExec[1] ?? null, coincidenciaExec[2]);
        if (objeto && objeto.parametros.length > 0) {
          agregar(
            'Parámetros de ' + objeto.nombre,
            Kind.Snippet,
            objeto.parametros.map((parametro) => parametro.split(' ')[0]).join(', '),
            `${objeto.esquema}.${objeto.nombre}`,
            objeto.parametros.join('\n'),
          );
        }
      }

      for (const palabraClave of PALABRAS_RESERVADAS) {
        agregar(palabraClave, Kind.Keyword, palabraClave);
      }
      agregar('GROUP BY', Kind.Keyword, 'GROUP BY ');
      agregar('ORDER BY', Kind.Keyword, 'ORDER BY ');
      agregar('LEFT JOIN', Kind.Keyword, 'LEFT JOIN ');
      agregar('INNER JOIN', Kind.Keyword, 'INNER JOIN ');

      for (const funcion of FUNCIONES_TSQL) {
        if (funcion.startsWith('@')) continue;
        agregar(funcion, Kind.Function, `${funcion}($1)`, 'Función T-SQL', undefined, true);
      }

      const mapa = mapaAliasDesdeSql(textoCompleto);
      const columnasVistas = new Set<string>();
      for (const objeto of mapa.values()) {
        if (!objeto) continue;
        for (const columna of objeto.columnas) {
          const clave = columna.nombre.toLowerCase();
          if (columnasVistas.has(clave)) continue;
          columnasVistas.add(clave);
          agregar(columna.nombre, Kind.Field, entreCorchetesSiNecesario(columna.nombre), `${columna.tipo} · ${objeto.nombre}`);
        }
      }

      if (catalogoVigente) {
        for (const esquema of catalogoVigente.esquemas) {
          agregar(esquema, Kind.Module, `${entreCorchetesSiNecesario(esquema)}.`, 'Esquema');
        }
        for (const objeto of catalogoVigente.objetos) {
          const detalleColumnas = objeto.columnas.length > 0 ? `\n${objeto.columnas.slice(0, 30).map((columna) => `${columna.nombre} ${columna.tipo}`).join('\n')}` : '';
          const detalleParametros = objeto.parametros.length > 0 ? `\n${objeto.parametros.join('\n')}` : '';
          agregar(
            calificado(objeto.esquema, objeto.nombre),
            tipoAEntrada(objeto),
            calificado(objeto.esquema, objeto.nombre),
            objeto.tipo,
            detalleColumnas || detalleParametros || undefined,
          );
          agregar(objeto.nombre, tipoAEntrada(objeto), entreCorchetesSiNecesario(objeto.nombre), `${objeto.tipo} · ${objeto.esquema}`);
        }
      }

      for (const base of basesVigentes) {
        agregar(base, Kind.Module, `${entreCorchetesSiNecesario(base)}.`, 'Base de datos');
      }

      agregar('SELECT TOP', Kind.Snippet, 'SELECT TOP (100) *\nFROM $1\nWHERE $2\nORDER BY $0', 'Plantilla: consulta', undefined, true);
      agregar('INSERT INTO', Kind.Snippet, 'INSERT INTO ${1:[dbo].[Tabla]} (${2:Columnas})\nVALUES ($3);', 'Plantilla: insert', undefined, true);
      agregar('UPDATE', Kind.Snippet, 'UPDATE ${1:[dbo].[Tabla]}\nSET ${2:Columna} = ${3:Valor}\nWHERE $0;', 'Plantilla: update', undefined, true);
      agregar('DELETE FROM', Kind.Snippet, 'DELETE FROM ${1:[dbo].[Tabla]}\nWHERE $0;', 'Plantilla: delete', undefined, true);
      agregar('CREATE TABLE', Kind.Snippet, 'CREATE TABLE ${1:[dbo].[Tabla]} (\n    ${2:[id]} INT NOT NULL,\n    $0\n);', 'Plantilla: crear tabla', undefined, true);
      agregar('CREATE PROCEDURE', Kind.Snippet, 'CREATE PROCEDURE ${1:[dbo].[usp_Nombre]}\n    ${2:@Parametro} INT\nAS\nBEGIN\n    SET NOCOUNT ON;\n    $0\nEND;', 'Plantilla: procedimiento', undefined, true);
      agregar('CTE (WITH)', Kind.Snippet, 'WITH ${1:Datos} AS (\n    SELECT $2\n    FROM $3\n)\nSELECT * FROM ${1:Datos}\nWHERE $0;', 'Plantilla: CTE', undefined, true);
      agregar('CASE', Kind.Snippet, 'CASE WHEN ${1:Condicion} THEN ${2:Valor}\n     ELSE ${3:Valor} END', 'Plantilla: CASE', undefined, true);
      agregar('LEFT JOIN plantilla', Kind.Snippet, 'LEFT JOIN ${1:[dbo].[Tabla]} AS ${2:t}\n    ON ${2:t}.${3:ColumnaFK} = ${4:tPrincipal}.${3:ColumnaFK}', 'Plantilla: LEFT JOIN', undefined, true);

      return { suggestions, incomplete: true };
    },
  });

  monaco.languages.registerHoverProvider('sql', {
    provideHover: (modelo, posicion) => {
      const palabra = modelo.getWordAtPosition(posicion);
      if (!palabra || !catalogoVigente) return null;
      const textoLinea = modelo.getLineContent(posicion.lineNumber);
      const antes = textoLinea.slice(0, palabra.startColumn - 1);
      const partesAntes = /(?:^|[\s(,.=])(\S+)\.\s*$/.exec(antes);
      const esquemaPrevio = partesAntes?.[1]?.replace(/^\[/, '').replace(/\]$/, '') ?? null;
      const objeto = buscarObjeto(esquemaPrevio, palabra.word);
      if (!objeto) return null;
      const lineas = [
        `**${objeto.tipo}** \`${objeto.esquema}.${objeto.nombre}\``,
      ];
      if (objeto.parametros.length > 0) {
        lineas.push('', 'Parámetros:', ...objeto.parametros.map((parametro) => `- ${parametro}`));
      }
      if (objeto.columnas.length > 0) {
        lineas.push('', 'Columnas:', ...objeto.columnas.slice(0, 40).map((columna) => `- ${columna.nombre} ${columna.tipo}${columna.esNulable ? '' : ' NOT NULL'}`));
        if (objeto.columnas.length > 40) lineas.push(`- …y ${objeto.columnas.length - 40} más`);
      }
      return {
        contents: [{ value: lineas.join('\n') }],
        range: new monaco.Range(posicion.lineNumber, palabra.startColumn, posicion.lineNumber, palabra.endColumn),
      };
    },
  });
}

export function MonacoSqlEditor({
  valor,
  onCambio,
  catalogo,
  bases,
  baseDatos,
  idConexion,
  temaOscuro,
  validarTick,
  onEjecutar,
  apiRef,
}: MonacoSqlEditorProps) {
  const contenedorRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const propsRef = useRef({ onCambio, onEjecutar, idConexion, baseDatos });
  useEffect(() => {
    propsRef.current = { onCambio, onEjecutar, idConexion, baseDatos };
  }, [onCambio, onEjecutar, idConexion, baseDatos]);
  const cambiandoExternoRef = useRef(false);
  const diagnosticosLocalesRef = useRef<DiagnosticoLocal[]>([]);
  const diagnosticosServidorRef = useRef<DiagnosticoSql[]>([]);
  const catalogoRef = useRef<CatalogoSql | null>(catalogo);
  const [textoActual, setTextoActual] = useState(valor);
  const valorInicialRef = useRef(valor);
  const temaInicialRef = useRef(temaOscuro);
  const secuenciaValidacionRef = useRef(0);

  useEffect(() => {
    catalogoVigente = catalogo;
    catalogoRef.current = catalogo;
    const editor = editorRef.current;
    const modelo = editor?.getModel();
    if (editor && modelo) {
      monaco.editor.setModelMarkers(modelo, 'lefarma-sql', []);
      const locales = analizarSql(modelo.getValue(), catalogo, propsRef.current.baseDatos);
      diagnosticosLocalesRef.current = locales;
      aplicarMarcadores(modelo, locales, diagnosticosServidorRef.current);
    }
  }, [catalogo]);

  useEffect(() => {
    basesVigentes = bases;
  }, [bases]);

  const aplicarLocal = () => {
    const editor = editorRef.current;
    const modelo = editor?.getModel();
    if (!editor || !modelo) return;
    const locales = analizarSql(modelo.getValue(), catalogoRef.current, propsRef.current.baseDatos);
    diagnosticosLocalesRef.current = locales;
    aplicarMarcadores(modelo, locales, diagnosticosServidorRef.current);
  };

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.updateOptions({ theme: temaOscuro ? 'vs-dark' : 'vs' });
  }, [temaOscuro]);

  useEffect(() => {
    if (validarTick === 0) return;
    const editor = editorRef.current;
    const modelo = editor?.getModel();
    if (!editor || !modelo || !propsRef.current.idConexion) return;
    const secuencia = (secuenciaValidacionRef.current += 1);
    void validarSintaxis(propsRef.current.idConexion, propsRef.current.baseDatos ?? undefined, modelo.getValue())
      .then((resultado) => {
        if (secuencia !== secuenciaValidacionRef.current) return;
        diagnosticosServidorRef.current = resultado.diagnosticos;
        aplicarMarcadores(modelo, diagnosticosLocalesRef.current, resultado.diagnosticos);
      })
      .catch(() => {
        if (secuencia !== secuenciaValidacionRef.current) return;
        diagnosticosServidorRef.current = [];
      });
  }, [validarTick]);

  useEffect(() => {
    const temporizador = setTimeout(() => {
      aplicarLocal();
    }, 250);
    return () => clearTimeout(temporizador);
  }, [textoActual]);

  useEffect(() => {
    const temporizador = setTimeout(() => {
      const idConexionActual = propsRef.current.idConexion;
      const editor = editorRef.current;
      const modelo = editor?.getModel();
      if (!idConexionActual || !editor || !modelo || modelo.getValue().trim().length === 0) {
        diagnosticosServidorRef.current = [];
        if (editor && modelo) aplicarMarcadores(modelo, diagnosticosLocalesRef.current, []);
        return;
      }
      const secuencia = (secuenciaValidacionRef.current += 1);
      void validarSintaxis(idConexionActual, propsRef.current.baseDatos ?? undefined, modelo.getValue())
        .then((resultado) => {
          if (secuencia !== secuenciaValidacionRef.current) return;
          diagnosticosServidorRef.current = resultado.diagnosticos;
          aplicarMarcadores(modelo, diagnosticosLocalesRef.current, resultado.diagnosticos);
        })
        .catch(() => {
          if (secuencia !== secuenciaValidacionRef.current) return;
          diagnosticosServidorRef.current = [];
          aplicarMarcadores(modelo, diagnosticosLocalesRef.current, []);
        });
    }, 1100);
    return () => clearTimeout(temporizador);
  }, [textoActual, idConexion, baseDatos]);

  useEffect(() => {
    const contenedor = contenedorRef.current;
    if (!contenedor) return;
    asegurarProveedores();

    const editor = monaco.editor.create(contenedor, {
      value: valorInicialRef.current,
      language: 'sql',
      theme: temaInicialRef.current ? 'vs-dark' : 'vs',
      automaticLayout: true,
      minimap: { enabled: false },
      fontSize: 13,
      fontFamily: "'Geist Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
      wordWrap: 'on',
      smoothScrolling: true,
      padding: { top: 8 },
      suggest: { showKeywords: true, showSnippets: true, showFunctions: true, showClasses: true, showMethods: true, showFields: true, showVariables: true },
      quickSuggestions: { other: true, comments: false, strings: false },
      parameterHints: { enabled: true },
      hover: { enabled: 'on' },
    });
    editorRef.current = editor;

    const disposicionCambio = editor.onDidChangeModelContent(() => {
      const texto = editor.getValue();
      setTextoActual(texto);
      if (!cambiandoExternoRef.current) {
        propsRef.current.onCambio(texto);
      }
    });

    editor.addAction({
      id: 'lefarma-sql-formatear',
      label: 'Formatear SQL',
      contextMenuGroupId: '9_modification',
      contextMenuOrder: 2,
      keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyF],
      run: () => {
        apiRef.current?.formatear();
      },
    });

    const ejecutar = () => {
      const seleccion = editor.getSelection();
      const modelo = editor.getModel();
      if (!modelo) return;
      const textoSeleccion = seleccion && !seleccion.isEmpty() ? modelo.getValueInRange(seleccion) : null;
      const posicion = editor.getPosition();
      const offset = posicion ? modelo.getOffsetAt(posicion) : 0;
      propsRef.current.onEjecutar(textoSeleccion, offset);
    };

    editor.addAction({
      id: 'lefarma-sql-ejecutar',
      label: 'Ejecutar consulta',
      contextMenuGroupId: '9_run',
      keybindings: [monaco.KeyCode.F5, monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter],
      run: ejecutar,
    });

    apiRef.current = {
      insertar: (texto) => {
        editor.focus();
        const seleccion = editor.getSelection();
        const modelo = editor.getModel();
        if (!modelo || !seleccion) return;
        const fin = modelo.getOffsetAt({ lineNumber: seleccion.endLineNumber, column: seleccion.endColumn });
        editor.executeEdits('lefarma-sql-insertar', [
          { range: seleccion, text: texto, forceMoveMarkers: true },
        ]);
        const nuevaPosicion = modelo.getPositionAt(fin + texto.length);
        editor.setPosition(nuevaPosicion);
        editor.revealPositionInCenterIfOutsideViewport(nuevaPosicion);
      },
      irALinea: (linea) => {
        editor.focus();
        const modelo = editor.getModel();
        if (!modelo) return;
        const destino = Math.min(Math.max(1, linea), Math.max(1, modelo.getLineCount()));
        editor.setPosition({ lineNumber: destino, column: 1 });
        editor.revealPositionInCenterIfOutsideViewport({ lineNumber: destino, column: 1 });
      },
      formatear: () => {
        const modelo = editor.getModel();
        if (!modelo) return false;
        const original = modelo.getValue();
        if (original.trim().length === 0) return false;
        let formateado = original;
        try {
          formateado = format(original, {
            language: 'transactsql',
            keywordCase: 'upper',
            tabWidth: 4,
            linesBetweenQueries: 2,
            logicalOperatorNewline: 'before',
          });
        } catch {
          return false;
        }
        if (formateado === original) return false;
        cambiandoExternoRef.current = true;
        editor.setValue(formateado);
        cambiandoExternoRef.current = false;
        propsRef.current.onCambio(formateado);
        setTextoActual(formateado);
        return true;
      },
      enfocar: () => editor.focus(),
    };

    return () => {
      disposicionCambio.dispose();
      apiRef.current = null;
      editor.dispose();
      editorRef.current = null;
    };
  }, [apiRef]);

  useEffect(() => {
    const editor = editorRef.current;
    const modelo = editor?.getModel();
    if (!editor || !modelo) return;
    if (modelo.getValue() !== valor) {
      cambiandoExternoRef.current = true;
      modelo.setValue(valor);
      cambiandoExternoRef.current = false;
      setTextoActual(valor);
    }
  }, [valor]);

  return <div ref={contenedorRef} className="h-full w-full" />;
}

function aplicarMarcadores(
  modelo: monaco.editor.ITextModel,
  locales: DiagnosticoLocal[],
  servidor: DiagnosticoSql[],
): void {
  const marcadores: monaco.editor.IMarkerData[] = [];
  for (const diagnostico of locales) {
    marcadores.push({
      severity: diagnostico.severidad === 'error' ? monaco.MarkerSeverity.Error : monaco.MarkerSeverity.Warning,
      message: diagnostico.mensaje,
      startLineNumber: diagnostico.linea,
      endLineNumber: diagnostico.linea,
      startColumn: diagnostico.columnaInicio,
      endColumn: Math.max(diagnostico.columnaInicio + 1, diagnostico.columnaFin),
    });
  }
  for (const diagnostico of servidor) {
    const linea = Math.min(Math.max(1, diagnostico.linea), Math.max(1, modelo.getLineCount()));
    const columna = Math.max(1, diagnostico.columna ?? 1);
    const finLinea = Math.max(columna + 1, modelo.getLineMaxColumn(linea));
    marcadores.push({
      severity: monaco.MarkerSeverity.Error,
      message: diagnostico.numero ? `${diagnostico.mensaje} (error ${diagnostico.numero})` : diagnostico.mensaje,
      startLineNumber: linea,
      endLineNumber: linea,
      startColumn: columna,
      endColumn: finLinea,
      source: 'SQL Server (SET PARSEONLY)',
    });
  }
  monaco.editor.setModelMarkers(modelo, 'lefarma-sql', marcadores);
}
