import { test, expect, type ConsoleMessage, type Page, type Response } from '@playwright/test';

const USUARIO = '54';
const PASSWORD = 'tt01tt';

const RUTA_CONFIGURACION = '/configuracion';
const PATRON_NAMESPACES = '**/api/configuracion/variables/namespaces';
const PATRON_ESQUEMA = '**/api/consultas/configuracion.variables/esquema';

const HTML_FALSO =
  '<!DOCTYPE html><html lang="es"><head><title>Lefarma</title></head><body><div id="root">SPA</div></body></html>';

const GRUPOS_NIVEL_UNO = ['Definición', 'Operación'];
const GRUPOS_NIVEL_DOS = ['Identificación', 'Clasificación', 'Estado', 'Disponibilidad'];

interface Observacion {
  erroresConsola: string[];
  avisosDataTable: string[];
  erroresPagina: string[];
  respuestasHtmlApi: string[];
}

function observar(page: Page): Observacion {
  const observacion: Observacion = {
    erroresConsola: [],
    avisosDataTable: [],
    erroresPagina: [],
    respuestasHtmlApi: [],
  };

  page.on('console', (mensaje: ConsoleMessage) => {
    const texto = mensaje.text();
    if (texto.startsWith('[DataTable]')) {
      observacion.avisosDataTable.push(texto);
      return;
    }
    if (mensaje.type() === 'error') {
      observacion.erroresConsola.push(texto);
    }
  });

  page.on('pageerror', (error: Error) => {
    observacion.erroresPagina.push(`${error.name}: ${error.message}`);
  });

  page.on('response', (respuesta: Response) => {
    const url = respuesta.url();
    if (!url.includes('/api/')) return;
    const tipo = (respuesta.headers()['content-type'] ?? '').toLowerCase();
    if (tipo.includes('text/html')) {
      observacion.respuestasHtmlApi.push(`${respuesta.status()} ${tipo} ${url}`);
    }
  });

  return observacion;
}

async function iniciarSesion(page: Page): Promise<void> {
  await page.goto('/', { waitUntil: 'domcontentloaded' });

  const inputUsuario = page.locator('input[type="text"]');
  await expect(inputUsuario).toBeVisible();
  await inputUsuario.fill(USUARIO);
  await page.locator('button[type="submit"]').click();

  const inputPassword = page.locator('input[type="password"]');
  await expect(inputPassword).toBeVisible({ timeout: 10_000 });
  await inputPassword.fill(PASSWORD);
  await page.locator('button[type="submit"]').click();

  await page.waitForURL(/\/(hub|dashboard)/, { timeout: 20_000 });
}

async function irAConfiguracion(page: Page): Promise<void> {
  await page.goto(RUTA_CONFIGURACION, { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveURL(/\/configuracion$/, { timeout: 20_000 });
  await expect(page.getByRole('tab', { name: /Variables/ })).toBeVisible({ timeout: 20_000 });
}

/** La tabla terminó de cargar, tenga variables o no (los datos cambian por ambiente). */
async function esperarTablaCargada(page: Page): Promise<void> {
  await expect(page.getByText(/Total:\s*\d+/).first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Cargando…')).toHaveCount(0, { timeout: 20_000 });
}

function afirmarSinRuido(observacion: Observacion, permitirHtmlApi = false): void {
  expect(
    observacion.erroresPagina,
    `Excepciones no capturadas en la página:\n${observacion.erroresPagina.join('\n')}`
  ).toEqual([]);

  expect(
    observacion.erroresConsola,
    `Errores de consola:\n${observacion.erroresConsola.join('\n')}`
  ).toEqual([]);

  expect(
    observacion.avisosDataTable,
    `Avisos [DataTable]:\n${observacion.avisosDataTable.join('\n')}`
  ).toEqual([]);

  if (!permitirHtmlApi) {
    expect(
      observacion.respuestasHtmlApi,
      `Respuestas /api/ con content-type text/html:\n${observacion.respuestasHtmlApi.join('\n')}`
    ).toEqual([]);
  }
}

test.use({ screenshot: 'only-on-failure', trace: 'retain-on-failure' });
test.setTimeout(90_000);

test.describe('Configuración · E2E adversarial', () => {
  let observacion: Observacion | null = null;

  // eslint-disable-next-line no-empty-pattern
  test.afterEach(async ({}, testInfo) => {
    if (!observacion || testInfo.status === testInfo.expectedStatus) return;
    await testInfo.attach('observaciones-configuracion', {
      body: JSON.stringify(observacion, null, 2),
      contentType: 'application/json',
    });
  });

  test('la pestaña Variables muestra cabeceras de tres niveles y el estado vacío', async ({
    page,
  }) => {
    await iniciarSesion(page);
    observacion = observar(page);

    await irAConfiguracion(page);
    await esperarTablaCargada(page);

    const tabVariables = page.getByRole('tab', { name: /Variables/ });
    const contador = (await tabVariables.locator('span').last().textContent())?.trim() ?? '';
    expect(contador, 'El contador de la pestaña Variables debe ser numérico').toMatch(/^\d+$/);
    expect(contador, 'El contador de la pestaña Variables no debe ser NaN').not.toContain('NaN');

    const filasCabecero = page.locator('thead').first().locator('tr');
    await expect(filasCabecero).toHaveCount(3);

    const gruposNivelUno = filasCabecero.nth(0).locator('th[scope="colgroup"]');
    await expect(gruposNivelUno).toHaveText(GRUPOS_NIVEL_UNO);
    await expect(gruposNivelUno.nth(0)).toHaveAttribute('colspan', '4');
    await expect(gruposNivelUno.nth(1)).toHaveAttribute('colspan', '3');

    const gruposNivelDos = filasCabecero.nth(1).locator('th[scope="colgroup"]');
    await expect(gruposNivelDos).toHaveText(GRUPOS_NIVEL_DOS);
    await expect(gruposNivelDos.nth(0)).toHaveAttribute('colspan', '1');
    await expect(gruposNivelDos.nth(1)).toHaveAttribute('colspan', '3');
    await expect(gruposNivelDos.nth(2)).toHaveAttribute('colspan', '2');
    await expect(gruposNivelDos.nth(3)).toHaveAttribute('colspan', '1');

    const hojas = filasCabecero.nth(2).locator('th[scope="col"]');
    await expect(hojas.first()).toBeVisible();
    const textoHojas = (await hojas.allTextContents()).map((texto) => texto.trim());
    expect(textoHojas, `Cabeceras hoja inesperadas: ${textoHojas.join(' | ')}`).toEqual(
      expect.arrayContaining([
        'Variable',
        'Módulo',
        'Namespace',
        'Tipo',
        'Valor',
        'Estado',
        'Destinos',
      ])
    );

    await expect(page.getByText('Aún no hay variables', { exact: true })).toBeVisible();

    afirmarSinRuido(observacion);
  });

  test('el selector de columnas agrega, quita y mantiene los grupos consistentes', async ({
    page,
  }) => {
    await iniciarSesion(page);
    observacion = observar(page);

    await irAConfiguracion(page);
    await esperarTablaCargada(page);

    const filasCabecero = page.locator('thead').first().locator('tr');
    const hojas = filasCabecero.nth(2).locator('th[scope="col"]');
    const grupoClasificacion = page.locator('thead th[scope="colgroup"]', {
      hasText: 'Clasificación',
    });

    const botonColumnas = page.getByRole('button', { name: 'Configurar columnas' });
    await expect(botonColumnas).toBeVisible();
    await botonColumnas.click();

    const casillaClave = page.getByRole('checkbox', { name: 'Clave' });
    await expect(casillaClave).not.toBeChecked();
    await casillaClave.check();
    await expect(page.locator('thead th[scope="col"]', { hasText: 'Clave' })).toBeVisible();

    await casillaClave.uncheck();
    await expect(page.locator('thead th[scope="col"]', { hasText: 'Clave' })).toHaveCount(0);

    const casillaTipo = page.getByRole('checkbox', { name: 'Tipo' });
    await expect(grupoClasificacion).toHaveAttribute('colspan', '3');
    await casillaTipo.uncheck();
    await expect(hojas.filter({ hasText: 'Tipo' })).toHaveCount(0);
    await expect(grupoClasificacion).toHaveAttribute('colspan', '2');

    await casillaTipo.check();
    await expect(hojas.filter({ hasText: 'Tipo' })).toBeVisible();
    await expect(grupoClasificacion).toHaveAttribute('colspan', '3');

    afirmarSinRuido(observacion);
  });

  test('si namespaces responde HTML, la página no truena y el filtro de namespace sigue usable', async ({
    page,
  }) => {
    await iniciarSesion(page);
    observacion = observar(page);

    await page.route(PATRON_NAMESPACES, (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: HTML_FALSO })
    );

    await irAConfiguracion(page);
    await esperarTablaCargada(page);

    const mensajesConTypeError = [
      ...observacion.erroresConsola,
      ...observacion.erroresPagina,
    ].filter((texto) => texto.includes('TypeError') || texto.includes('is not a function'));
    expect(
      mensajesConTypeError,
      `La respuesta HTML de namespaces se trató como datos:\n${mensajesConTypeError.join('\n')}`
    ).toEqual([]);

    const selectorNamespace = page.getByRole('combobox', { name: 'Filtrar por namespace' });
    await expect(selectorNamespace).toBeVisible();
    await selectorNamespace.click();
    await expect(page.getByRole('option', { name: 'Todos los namespaces' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(selectorNamespace).toBeVisible();

    const filasCabecero = page.locator('thead').first().locator('tr');
    await expect(filasCabecero.nth(1).locator('th[scope="colgroup"]')).toHaveText(GRUPOS_NIVEL_DOS);

    expect(
      observacion.respuestasHtmlApi.length,
      'La intercepción de namespaces debía producir al menos una respuesta HTML'
    ).toBeGreaterThanOrEqual(1);
    for (const respuesta of observacion.respuestasHtmlApi) {
      expect(respuesta, `Respuesta /api/ inesperada:\n${respuesta}`).toContain(
        '/api/configuracion/variables/namespaces'
      );
      expect(respuesta).toContain('text/html');
    }

    afirmarSinRuido(observacion, true);
  });

  test('si el esquema de la consulta responde HTML, la tabla muestra un error legible y no rompe', async ({
    page,
  }) => {
    await iniciarSesion(page);
    observacion = observar(page);

    await page.route(PATRON_ESQUEMA, (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: HTML_FALSO })
    );

    await irAConfiguracion(page);

    await expect(
      page.getByText('El servidor devolvió una respuesta inesperada.', { exact: true })
    ).toBeVisible({
      timeout: 20_000,
    });

    await expect(page.getByRole('button', { name: 'Crear variable' })).toBeVisible();
    await expect(page.getByRole('tab', { name: /Módulos/ })).toBeVisible();

    // Sin esquema no hay columnas; la única celda permitida es el relleno vacío (aria-hidden)
    // que completa el ancho de la tabla.
    const filasCabecero = page.locator('thead').first().locator('tr');
    await expect(filasCabecero.locator('th:not([aria-hidden])')).toHaveCount(0);

    afirmarSinRuido(observacion, true);

    expect(
      observacion.respuestasHtmlApi.length,
      'La intercepción del esquema debía producir al menos una respuesta HTML'
    ).toBeGreaterThanOrEqual(1);
    for (const respuesta of observacion.respuestasHtmlApi) {
      expect(respuesta).toContain('/api/consultas/configuracion.variables/esquema');
    }
  });
});
