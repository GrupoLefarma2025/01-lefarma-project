import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ConfiguracionTablaDialog } from '@/components/table/ConfiguracionTablaDialog';
import { DEFINICION_TABLA_VARIABLES, crearConfiguracionTablaInicial } from '../configuracionTabla';

describe('ConfiguracionTablaDialog', () => {
  it('aplica columnas, filtros y cabeceras desde el borrador', async () => {
    const user = userEvent.setup();
    const onAplicar = vi.fn();

    render(
      <ConfiguracionTablaDialog
        initial={crearConfiguracionTablaInicial()}
        definicion={DEFINICION_TABLA_VARIABLES}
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
        columnasFiltrables: expect.not.arrayContaining(['nombre']),
        filtrosVisibles: expect.not.arrayContaining(['namespace']),
        mostrarCabeceras: false,
      })
    );
  });

  it('habilita orden y filtro en Destinos y fija la altura', async () => {
    const user = userEvent.setup();
    const onAplicar = vi.fn();

    render(
      <ConfiguracionTablaDialog
        initial={crearConfiguracionTablaInicial()}
        definicion={DEFINICION_TABLA_VARIABLES}
        onAplicar={onAplicar}
        onCerrar={vi.fn()}
      />
    );

    const filaDestinos = screen.getByText('Destinos').closest('div.rounded-lg') as HTMLElement;
    const [ordenable, filtrable] = within(filaDestinos)
      .getAllByRole('checkbox')
      .slice(1);
    expect(ordenable).not.toBeChecked();
    expect(filtrable).not.toBeChecked();
    await user.click(ordenable);
    await user.click(filtrable);

    await user.click(screen.getByRole('tab', { name: 'Vista' }));
    await user.click(screen.getByRole('button', { name: '800 px' }));
    await user.click(screen.getByRole('combobox', { name: 'Filas por página' }));
    await user.click(await screen.findByRole('option', { name: '50' }));
    await user.click(screen.getByRole('button', { name: 'Aplicar cambios' }));

    expect(onAplicar).toHaveBeenCalledWith(
      expect.objectContaining({
        columnasOrdenables: expect.arrayContaining(['destinos']),
        columnasFiltrables: expect.arrayContaining(['destinos']),
        alturaTabla: 800,
        tamanoPagina: 50,
      })
    );
  });

  it('restablece y aplica de inmediato la configuración original', async () => {
    const user = userEvent.setup();
    const onAplicar = vi.fn();

    render(
      <ConfiguracionTablaDialog
        initial={{
          ...crearConfiguracionTablaInicial(),
          columnasVisibles: ['clave'],
          alturaTabla: null,
          tamanoPagina: 100,
        }}
        definicion={DEFINICION_TABLA_VARIABLES}
        onAplicar={onAplicar}
        onCerrar={vi.fn()}
      />
    );

    await user.click(screen.getByRole('button', { name: /Restablecer configuración original/ }));

    expect(onAplicar).toHaveBeenCalledWith(crearConfiguracionTablaInicial());
  });

  it('cancela sin aplicar el borrador', async () => {
    const user = userEvent.setup();
    const onCerrar = vi.fn();
    const onAplicar = vi.fn();

    render(
      <ConfiguracionTablaDialog
        initial={crearConfiguracionTablaInicial()}
        definicion={DEFINICION_TABLA_VARIABLES}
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
