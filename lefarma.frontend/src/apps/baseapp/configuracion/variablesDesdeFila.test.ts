import { describe, expect, it } from 'vitest';
import { variableDesdeFila } from './variablesDesdeFila';

describe('variableDesdeFila', () => {
  it('convierte una fila del motor de consultas a VariableConfiguracion', () => {
    const variable = variableDesdeFila({
      idVariable: 7,
      clave: 'smtp.host',
      nombre: 'Servidor SMTP',
      descripcion: 'Host del correo',
      tipoDato: 'string',
      valorJson: '"smtp.grupolefarma.com"',
      esquema: '{"type":"string"}',
      disponibleBackend: true,
      disponibleFrontend: 'true',
      disponibleSql: false,
      disponibleIntegraciones: 1,
      activo: true,
      version: 4,
      fechaModificacion: '2026-12-01T10:15:00',
      idModulo: 3,
    });

    expect(variable).toEqual({
      idVariable: 7,
      clave: 'smtp.host',
      nombre: 'Servidor SMTP',
      descripcion: 'Host del correo',
      tipoDato: 'string',
      valor: 'smtp.grupolefarma.com',
      esquema: { type: 'string' },
      disponibleBackend: true,
      disponibleFrontend: true,
      disponibleSql: false,
      disponibleIntegraciones: true,
      activo: true,
      version: 4,
      fechaCreacion: '',
      fechaModificacion: '2026-12-01T10:15:00',
      idModulo: 3,
    });
  });

  it('deja nulos los valores ausentes y los JSON inválidos', () => {
    const variable = variableDesdeFila({
      idVariable: 8,
      clave: 'viaticos.limite',
      nombre: 'Límite',
      tipoDato: 'decimal',
      valorJson: 'no-es-json',
      esquema: '',
      activo: false,
      version: 1,
      idModulo: null,
    });

    expect(variable.valor).toBeNull();
    expect(variable.esquema).toBeNull();
    expect(variable.descripcion).toBeNull();
    expect(variable.idModulo).toBeNull();
    expect(variable.disponibleBackend).toBe(false);
    expect(variable.fechaModificacion).toBe('');
  });
});
