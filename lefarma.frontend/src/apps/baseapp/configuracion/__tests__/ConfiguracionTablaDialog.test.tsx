import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ConfiguracionTablaDialog } from '../components/ConfiguracionTablaDialog';
import {
  COLUMNAS_CONFIGURABLES,
  FILTROS_CONFIGURABLES,
  crearConfiguracionTablaInicial,
} from '../configuracionTabla';

describe('ConfiguracionTablaDialog', () => {
  it('aplica columnas, filtros y cabeceras desde el borrador', async () => {
    const user = userEvent.setup();
    const onAplicar = vi.fn();

    render(
      <ConfiguracionTablaDialog
        initial={crearConfiguracionTablaInicial()}
        columnas={COLUMNAS_CONFIGURABLES}
        filtros={FILTROS_CONFIGURABLES}
        onAplicar={onAplicar}
        onCerrar={vi.fn()}
      />
    );

    expect(screen.getByText('Configurar tabla: configuración.variables')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Clave' }));
    await user.click(screen.getAllByRole('checkbox', { name: 'Filtrable' })[0]);
    await user.click(screen.getByRole('checkbox', { name: 'Mostrar grupos de cabecera' }));
    await user.click(screen.getByRole('tab', { name: 'Filtros' }));
    await user.click(screen.getByRole('checkbox', { name: 'Namespace' }));
    await user.click(screen.getByRole('button', { name: 'Aplicar cambios' }));

    expect(onAplicar).toHaveBeenCalledWith(
      expect.objectContaining({
        columnasVisibles: expect.arrayContaining(['clave', 'nombre']),
        columnasNoFiltrables: expect.arrayContaining(['nombre']),
        filtrosVisibles: expect.not.arrayContaining(['namespace']),
        mostrarCabeceras: false,
      })
    );
  });

  it('cancela sin aplicar el borrador', async () => {
    const user = userEvent.setup();
    const onCerrar = vi.fn();
    const onAplicar = vi.fn();

    render(
      <ConfiguracionTablaDialog
        initial={crearConfiguracionTablaInicial()}
        columnas={COLUMNAS_CONFIGURABLES}
        filtros={FILTROS_CONFIGURABLES}
        onAplicar={onAplicar}
        onCerrar={onCerrar}
      />
    );

    await user.click(screen.getByRole('checkbox', { name: 'Clave' }));
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(onCerrar).toHaveBeenCalledOnce();
    expect(onAplicar).not.toHaveBeenCalled();
  });
});
