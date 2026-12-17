import { expect, test } from '@playwright/test';

const destinos = [
  ['San Felipe', 'Jaral De Berrios, San Felipe, Guanajuato'],
  ['Apodaca', 'Calle Río Nilo, Apodaca, Nuevo León'],
  ['Cuernavaca', 'Centro, Cuernavaca, Morelos'],
  ['San Luis Potosí', 'Cuixcatitla, Tamazunchale, San Luis Potosí'],
  ['Residencial', 'Calle Universidad, Residencial'],
  ['Zapopan', 'Zapopan, Jalisco'],
  ['Monterrey', 'Monterrey, Nuevo León'],
  ['Querétaro', 'Querétaro, Querétaro'],
];

const solicitudes = destinos.map(([nombre, destino], indice) => ({
  id_solicitud: indice + 1,
  folio: `SOL-2026-${String(indice + 1).padStart(5, '0')}`,
  id_usuario_solicitante: 1,
  persona_solicitante: 'Brandom Rafael Ledesma Muñoz',
  persona_viajera: 'Brandom Rafael Ledesma Muñoz',
  estado: 'borrador',
  activo: true,
  fecha_creacion: `2026-12-${String(17 - indice).padStart(2, '0')}T10:00:00`,
  fecha_modificacion: `2026-12-${String(17 - indice).padStart(2, '0')}T10:00:00`,
  num_puntos: 1,
  datos: {
    version: 'solicitud-v2',
    destino,
    persona: { modo: 'mia', nombre: 'Brandom Rafael Ledesma Muñoz' },
    transporte: { modo: indice % 2 === 0 ? 'propio' : 'solicitado', compartir: false, acompanantes: [] },
    destinos: [{ punto: { nombre: nombre || destino } }],
    origen: { punto: { nombre: 'Origen' } },
    retorno: { destino: 'origen' },
  },
  opciones: [],
  eventos: [],
}));

test.use({ viewport: { width: 1451, height: 807 } });

test('la tabla de mis viajes no tiene scroll horizontal en pantalla de escritorio', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('accessToken', 'e2e-fake-token');
    localStorage.setItem(
      'user',
      JSON.stringify({
        id: 1,
        username: 'e2e',
        nombre: 'Brandom Rafael Ledesma Muñoz',
        correo: 'e2e@example.test',
        dominio: 'DC',
        roles: [],
        permisos: [],
      }),
    );
  });

  await page.route(/^https?:\/\/[^/]+:(?:5174|7034)\/api\//, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': '*',
    };
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers });
      return;
    }
    const fulfill = (data: unknown) =>
      route.fulfill({
        status: 200,
        headers,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, message: '', data }),
      });
    if (path === '/api/profile') {
      await fulfill({ permissions: [], detalle: {} });
      return;
    }
    if (path === '/api/viaticos/solicitudes/mis' && request.method() === 'GET') {
      await fulfill(solicitudes);
      return;
    }
    await fulfill([]);
  });

  await page.goto('/viaticos/mis-viajes', { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('viaje-1')).toBeVisible();
  await expect(page.getByRole('tab', { name: /Borradores/ })).toBeVisible();

  const desbordes = await page.evaluate(() => {
    const tabla = document.querySelector('table');
    if (!tabla) return ['sin tabla'];
    const resultados: string[] = [];
    let actual: HTMLElement | null = tabla;
    while (actual) {
      const estilo = getComputedStyle(actual);
      if (/(auto|scroll)/.test(estilo.overflowX) && actual.scrollWidth > actual.clientWidth + 1) {
        resultados.push(`${actual.className || actual.tagName}: ${actual.scrollWidth} > ${actual.clientWidth}`);
      }
      actual = actual.parentElement;
    }
    if (document.documentElement.scrollWidth > document.documentElement.clientWidth + 1) {
      resultados.push('documento con scroll horizontal');
    }
    return resultados;
  });

  expect(desbordes).toEqual([]);

  const cortados = await page.evaluate(() =>
    [...document.querySelectorAll('tbody td')]
      .filter((celda) => celda.scrollWidth > celda.clientWidth + 1)
      .map((celda) => celda.textContent?.trim() ?? ''),
  );
  expect(cortados).toEqual([]);
});
