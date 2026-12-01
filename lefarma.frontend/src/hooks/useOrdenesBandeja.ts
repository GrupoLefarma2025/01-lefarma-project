import { useCallback, useEffect, useState } from 'react';
import { API } from '@/shared/api/apiClient';
import type { ApiResponse, PagedResult } from '@/types/api.types';
import type { OrdenCompraResponse } from '@/types/ordenCompra.types';
import { toApiError } from '@/utils/errors';

export interface OrdenesBandejaQuery {
  page: number;
  pageSize: number;
  search: string;
  sortBy: string;
  sortDir: 'asc' | 'desc';
  idEmpresa?: number;
  idSucursal?: number;
  idWorkflow?: number;
  idUsuarioCreador?: number;
  idEstado?: number;
  estados?: number[];
  excluirEstados?: number[];
  incluirFinalizadas?: boolean;
}

export interface OrdenBandejaFiltro {
  id: number;
  nombre: string;
}

export interface OrdenesBandejaFiltros {
  creadores: OrdenBandejaFiltro[];
  empresas: OrdenBandejaFiltro[];
  flujos: OrdenBandejaFiltro[];
}

export interface UseOrdenesBandejaResult {
  data: PagedResult<OrdenCompraResponse> | null;
  items: OrdenCompraResponse[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  loading: boolean;
  error: string | null;
  refetch: () => void;
}

const FILTROS_VACIOS: OrdenesBandejaFiltros = { creadores: [], empresas: [], flujos: [] };
type FiltroCrudo = Record<string, unknown>;

function numeroDe(item: FiltroCrudo, keys: string[]): number {
  for (const key of keys) {
    const value = item[key];
    const numero = typeof value === 'number' ? value : Number(value);
    if (Number.isFinite(numero) && numero > 0) return numero;
  }
  return 0;
}

function nombreDe(item: FiltroCrudo): string {
  for (const key of [
    'nombre',
    'nombreCompleto',
    'nombreUsuario',
    'razonSocial',
    'nombreEmpresa',
    'nombreWorkflow',
    'name',
    'descripcion',
  ]) {
    const value = item[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

function opcionesDe(value: unknown, idKeys: string[]): OrdenBandejaFiltro[] {
  if (!Array.isArray(value)) return [];
  const opciones = value
    .filter((item): item is FiltroCrudo => typeof item === 'object' && item !== null)
    .map((item) => {
      const id = numeroDe(item, idKeys);
      return { id, nombre: nombreDe(item) || `#${id}` };
    })
    .filter((item) => item.id > 0);
  return [...new Map(opciones.map((item) => [item.id, item])).values()].sort((a, b) =>
    a.nombre.localeCompare(b.nombre, 'es')
  );
}

function normalizarFiltros(data: Record<string, unknown> | undefined): OrdenesBandejaFiltros {
  return {
    creadores: opcionesDe(data?.creadores, ['idUsuarioCreador', 'idUsuario', 'id']),
    empresas: opcionesDe(data?.empresas, ['idEmpresa', 'id']),
    flujos: opcionesDe(data?.flujos, ['idWorkflow', 'id']),
  };
}

/** Datos de la bandeja paginada; la búsqueda espera 300 ms y cada cambio cancela la petición anterior. */
export function useOrdenesBandeja(query: OrdenesBandejaQuery): UseOrdenesBandejaResult {
  const [data, setData] = useState<PagedResult<OrdenCompraResponse> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [debouncedSearch, setDebouncedSearch] = useState(query.search);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(query.search), 300);
    return () => clearTimeout(timer);
  }, [query.search]);

  const estadosKey = query.estados?.join(',') ?? '';
  const excluirKey = query.excluirEstados?.join(',') ?? '';

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const cargar = async () => {
      setLoading(true);
      setError(null);
      const params: Record<string, string | number | boolean> = {
        page: query.page,
        pageSize: query.pageSize,
        sortBy: query.sortBy,
        sortDir: query.sortDir,
      };
      if (query.incluirFinalizadas !== undefined) {
        params.incluirFinalizadas = query.incluirFinalizadas;
      }
      const busqueda = debouncedSearch.trim();
      if (busqueda) params.search = busqueda;
      if (query.idEmpresa) params.idEmpresa = query.idEmpresa;
      if (query.idSucursal) params.idSucursal = query.idSucursal;
      if (query.idWorkflow) params.idWorkflow = query.idWorkflow;
      if (query.idUsuarioCreador) params.idUsuarioCreador = query.idUsuarioCreador;
      if (query.idEstado) params.idEstado = query.idEstado;
      const estados = estadosKey ? estadosKey.split(',').map(Number).filter((id) => id > 0) : [];
      const excluirEstados = excluirKey ? excluirKey.split(',').map(Number).filter((id) => id > 0) : [];
      if (estados.length) params.estados = estados.join(',');
      if (excluirEstados.length) params.excluirEstados = excluirEstados.join(',');

      try {
        const res = await API.get<ApiResponse<PagedResult<OrdenCompraResponse>>>('/ordenes/bandeja', {
          params,
          signal: controller.signal,
        });
        if (!active) return;
        if (!res.data.success || !res.data.data) {
          setData(null);
          setError(res.data.message || 'No se pudo cargar la bandeja de órdenes.');
          return;
        }
        setData(res.data.data);
      } catch (err: unknown) {
        if (!active || controller.signal.aborted) return;
        setData(null);
        setError(toApiError(err).message || 'No se pudo cargar la bandeja de órdenes.');
      } finally {
        if (active) setLoading(false);
      }
    };

    void cargar();
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    query.page,
    query.pageSize,
    debouncedSearch,
    query.sortBy,
    query.sortDir,
    query.idEmpresa,
    query.idSucursal,
    query.idWorkflow,
    query.idUsuarioCreador,
    query.idEstado,
    estadosKey,
    excluirKey,
    query.incluirFinalizadas,
    reload,
  ]);

  const refetch = useCallback(() => setReload((value) => value + 1), []);

  return {
    data,
    items: data?.items ?? [],
    totalCount: data?.totalCount ?? 0,
    page: data?.page ?? query.page,
    pageSize: data?.pageSize ?? query.pageSize,
    totalPages: data?.totalPages ?? 0,
    loading,
    error,
    refetch,
  };
}

/** Catálogos de filtros de la bandeja; si el backend aún no los sirve, deja listas vacías. */
export function useOrdenesBandejaFiltros(): OrdenesBandejaFiltros {
  const [filtros, setFiltros] = useState<OrdenesBandejaFiltros>(FILTROS_VACIOS);

  useEffect(() => {
    const controller = new AbortController();
    void API.get<ApiResponse<Record<string, unknown>>>('/ordenes/bandeja/filtros', {
      signal: controller.signal,
    })
      .then((res) => {
        if (controller.signal.aborted || !res.data.success) return;
        setFiltros(normalizarFiltros(res.data.data));
      })
      .catch(() => {
        // Sin endpoint todavía: los selects quedan vacíos y la bandeja sigue funcionando.
      });
    return () => controller.abort();
  }, []);

  return filtros;
}
