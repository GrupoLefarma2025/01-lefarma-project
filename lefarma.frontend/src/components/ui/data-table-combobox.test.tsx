import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  DataTableComboBox,
  type DataTableComboBoxOption,
} from './data-table-combobox';

const TODOS: DataTableComboBoxOption = { value: 'todos', label: 'Todos' };

describe('DataTableComboBox', () => {
  it('usa opciones fijas y notifica la selección', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();

    render(
      <DataTableComboBox
        id="destino"
        label="Filtrar por destino"
        value="todos"
        onValueChange={onValueChange}
        options={[TODOS, { value: 'backend', label: 'Backend' }]}
      />
    );

    await user.click(screen.getByRole('combobox', { name: 'Filtrar por destino' }));
    await user.click(await screen.findByRole('option', { name: 'Backend' }));

    expect(onValueChange).toHaveBeenCalledWith('backend');
  });

  it('carga opciones mediante la consulta proporcionada por frontend', async () => {
    const user = userEvent.setup();
    const loadOptions = vi.fn().mockResolvedValue([
      TODOS,
      { value: 'ventas', label: 'ventas' },
    ]);

    render(
      <DataTableComboBox
        id="namespace"
        label="Filtrar por namespace"
        value="todos"
        onValueChange={vi.fn()}
        loadOptions={loadOptions}
      />
    );

    await waitFor(() => {
      expect(screen.getByRole('combobox', { name: 'Filtrar por namespace' })).toBeEnabled();
    });
    await user.click(screen.getByRole('combobox', { name: 'Filtrar por namespace' }));

    expect(await screen.findByRole('option', { name: 'ventas' })).toBeVisible();
    expect(loadOptions.mock.calls[0][0]).toBeInstanceOf(AbortSignal);
  });

  it('rechaza una respuesta inválida y asocia el error al control', async () => {
    const loadOptions = vi.fn().mockResolvedValue('<html>respuesta inesperada</html>');

    render(
      <DataTableComboBox
        id="namespace"
        label="Filtrar por namespace"
        value="todos"
        onValueChange={vi.fn()}
        loadOptions={loadOptions}
      />
    );

    const error = await screen.findByRole('status');
    const combo = screen.getByRole('combobox', { name: 'Filtrar por namespace' });

    expect(error).toHaveTextContent('No se pudieron cargar las opciones.');
    expect(combo).toBeDisabled();
    expect(combo).toHaveAttribute('aria-describedby', error.id);
  });

  it('cancela la consulta anterior y evita que sus opciones reemplacen las vigentes', async () => {
    let resolverPrimera: ((opciones: readonly DataTableComboBoxOption[]) => void) | undefined;
    const primera = vi.fn((signal: AbortSignal) => {
      signal.throwIfAborted();
      return new Promise<readonly DataTableComboBoxOption[]>((resolve) => {
        resolverPrimera = resolve;
      });
    });
    const segunda = vi.fn().mockResolvedValue([
      TODOS,
      { value: 'nuevo', label: 'Nuevo' },
    ]);
    const props = {
      id: 'namespace',
      label: 'Filtrar por namespace',
      value: 'todos',
      onValueChange: vi.fn(),
    };
    const { rerender } = render(
      <DataTableComboBox {...props} loadOptions={primera} refreshKey={0} />
    );

    await waitFor(() => expect(primera).toHaveBeenCalledTimes(1));
    rerender(<DataTableComboBox {...props} loadOptions={segunda} refreshKey={1} />);

    expect(primera.mock.calls[0][0].aborted).toBe(true);
    await waitFor(() => {
      expect(screen.getByRole('combobox', { name: 'Filtrar por namespace' })).toBeEnabled();
    });

    resolverPrimera?.([TODOS, { value: 'anterior', label: 'Anterior' }]);
    const user = userEvent.setup();
    await user.click(screen.getByRole('combobox', { name: 'Filtrar por namespace' }));

    expect(await screen.findByRole('option', { name: 'Nuevo' })).toBeVisible();
    expect(screen.queryByRole('option', { name: 'Anterior' })).not.toBeInTheDocument();
  });
});
