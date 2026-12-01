import type { FilaConsulta } from '@/components/ui/data-table-source/types';
import type { VariableConfiguracion } from './types';

function texto(valor: unknown): string {
  if (valor === null || valor === undefined) return '';
  return typeof valor === 'string' ? valor : String(valor);
}

function numero(valor: unknown): number {
  const numeroConvertido = typeof valor === 'number' ? valor : Number(valor);
  return Number.isFinite(numeroConvertido) ? numeroConvertido : 0;
}

function booleano(valor: unknown): boolean {
  return valor === true || valor === 'true' || valor === 1 || valor === '1';
}

function objetoJson(valor: unknown): unknown {
  if (valor === null || valor === undefined || valor === '') return null;
  if (typeof valor !== 'string') return valor;

  try {
    return JSON.parse(valor);
  } catch {
    return null;
  }
}

export function variableDesdeFila(fila: FilaConsulta): VariableConfiguracion {
  const idModulo =
    fila.idModulo === null || fila.idModulo === undefined || fila.idModulo === ''
      ? null
      : numero(fila.idModulo);

  return {
    idVariable: numero(fila.idVariable),
    clave: texto(fila.clave),
    nombre: texto(fila.nombre),
    descripcion: typeof fila.descripcion === 'string' && fila.descripcion ? fila.descripcion : null,
    tipoDato: texto(fila.tipoDato),
    valor: objetoJson(fila.valorJson),
    esquema: objetoJson(fila.esquema),
    disponibleBackend: booleano(fila.disponibleBackend),
    disponibleFrontend: booleano(fila.disponibleFrontend),
    disponibleSql: booleano(fila.disponibleSql),
    disponibleIntegraciones: booleano(fila.disponibleIntegraciones),
    activo: booleano(fila.activo),
    version: numero(fila.version),
    fechaCreacion: texto(fila.fechaCreacion),
    fechaModificacion: texto(fila.fechaModificacion),
    idModulo,
  };
}
