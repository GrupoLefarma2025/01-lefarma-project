import {
  test,
  expect,
  type Browser,
  type BrowserContext,
  type Page,
  type Response,
} from '@playwright/test';

/**
 * Catálogos de CxP en la tabla del servidor, conexiones SSE compartidas entre pestañas y
 * recarga sin parpadeo del layout. Solo navega y lee: no crea ni modifica registros.
 *
 * Mutación para comprobar la prueba de pestañas: E2E_SIN_SHARED_WORKER=1 quita SharedWorker
 * del navegador (cada pestaña abre sus streams como antes) y esa prueba debe fallar.
 */

const USUARIO = process.env.E2E_USUARIO ?? '54';
const PASSWORD = process.env.E2E_PASSWORD ?? 'tt01tt';

const CATALOGOS = [
  'empresas',
  'sucursales',
  'areas',
  'tipos-gasto',
  'medidas',
  'formas-pago',
  'tipos-impuesto',
  'centros-costo',
  'cuentas-contables',
  'estatus-orden',
  'proveedores',
  'regimenes-fiscales',
];

const ES_CONSULTA = /\/api\/consultas\/catalogos\.[^/?]+$/;

interface Observacion {
  errores: string[];
  apiHtml: string[];
  apiFallidas: string[];
}

function observar(page: Page): Observacion {
  const obs: Observacion = { errores: [], apiHtml: [], apiFallidas: [] };
  page.on('console', (mensaje) => {
    if (mensaje.type() === 'error' || mensaje.text().startsWith('[DataTable]')) {
      obs.errores.push(`${page.url()} → ${mensaje.text()}`);
    }
  });
  page.on('pageerror', (error) => obs.errores.push(`${page.url()} → ${error.name}: ${error.message}`));
  page.on('response', (respuesta: Response) => {
    const url = respuesta.url();
    if (!url.includes('/api/')) return;
    const tipo = (respuesta.headers()['content-type'] ?? '').toLowerCase();
    if (tipo.includes('text/html')) obs.apiHtml.push(`${respuesta.status()} ${url}`);
    if (url.includes('/api/consultas/') && respuesta.status() >= 400) {
      obs.apiFallidas.push(`${respuesta.status()} ${url}`);
    }
  });
  return obs;
}

async function iniciarSesion(page: Page): Promise<void> {
  await page.goto('/cxp/login', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="text"]').first().fill(USUARIO);
  await page.locator('button[type="submit"]').click();
  await page.locator('input[type="password"]').fill(PASSWORD);
  await page.locator('button[type="submit"]').click();
  // Tercer paso de CxP: empresa, sucursal y área ya vienen preseleccionadas.
  await page.getByRole('button', { name: 'Iniciar Sesión' }).click({ timeout: 20_000 });
  await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 30_000 });
}

let estadoSesion: Awaited<ReturnType<BrowserContext['storageState']>>;

async function nuevoContexto(browser: Browser): Promise<BrowserContext> {
  const contexto = await browser.newContext({ storageState: estadoSesion });
  if (process.env.E2E_SIN_SHARED_WORKER === '1') {
    await contexto.addInitScript(() => {
      // @ts-expect-error mutación de la prueba: navegador sin SharedWorker
      delete window.SharedWorker;
    });
  }
  return contexto;
}

/** Navega a un catálogo y espera la respuesta de datos del motor de consultas. */
async function abrirCatalogo(page: Page, catalogo: string, espera = 30_000): Promise<Response> {
  const datos = page.waitForResponse(
    (r) => r.request().method() === 'POST' && ES_CONSULTA.test(new URL(r.url()).pathname),
    { timeout: espera }
  );
  await page.goto(`/cxp/catalogos/${catalogo}`, { waitUntil: 'domcontentloaded' });
  return datos;
}

test.beforeAll(async ({ browser }) => {
  const contexto = await browser.newContext();
  const page = await contexto.newPage();
  await iniciarSesion(page);
  estadoSesion = await contexto.storageState();
  await contexto.close();
});

test('los 12 catálogos cargan sus datos sin errores de consola ni de API', async ({ browser }) => {
  const contexto = await nuevoContexto(browser);
  const page = await contexto.newPage();
  const obs = observar(page);

  for (const catalogo of CATALOGOS) {
    const respuesta = await abrirCatalogo(page, catalogo);
    expect(respuesta.status(), catalogo).toBe(200);
    const cuerpo = await respuesta.json();
    expect(cuerpo?.success, `${catalogo}: sobre {success,data}`).toBe(true);
    expect(Array.isArray(cuerpo?.data?.filas), `${catalogo}: filas es arreglo`).toBe(true);

    // La tabla muestra el total del servidor y deja de decir «Cargando…».
    await expect(page.getByText(/Total:\s*\d+/).first(), catalogo).toBeVisible();
    await expect(page.getByText('Cargando…'), catalogo).toHaveCount(0, { timeout: 15_000 });
    const filas = await page.locator('tbody tr').count();
    expect(filas, `${catalogo}: filas o estado vacío`).toBeGreaterThan(0);
  }

  expect(obs.apiHtml).toEqual([]);
  expect(obs.apiFallidas).toEqual([]);
  expect(obs.errores).toEqual([]);
  await contexto.close();
});

test('con 6 pestañas abiertas todas cargan sus datos (SSE compartido)', async ({ browser }) => {
  const contexto = await nuevoContexto(browser);
  const paginas: Page[] = [];
  for (let i = 0; i < 6; i++) {
    const page = await contexto.newPage();
    await abrirCatalogo(page, CATALOGOS[i]);
    paginas.push(page);
  }

  // Con todas abiertas (y sus streams vivos), cada una debe poder volver a consultar.
  for (const [i, page] of paginas.entries()) {
    const respuesta = await abrirCatalogo(page, CATALOGOS[(i + 6) % CATALOGOS.length], 15_000);
    expect(respuesta.status()).toBe(200);
  }
  await contexto.close();
});

test('al recargar, el layout no desaparece mientras carga la página', async ({ browser }) => {
  const contexto = await nuevoContexto(browser);
  const page = await contexto.newPage();
  await abrirCatalogo(page, 'formas-pago');

  // Registra cuándo el menú lateral se ve o se oculta y si sale el spinner de pantalla
  // completa. Al suspender, React no desmonta el layout: lo oculta con display:none, por eso
  // se mira la visibilidad y no solo si el elemento existe.
  await page.addInitScript(() => {
    const cambios: string[] = [];
    (window as unknown as { __layout: string[] }).__layout = cambios;
    let previo = '';
    const revisar = () => {
      const menu = document.querySelector<HTMLElement>('[data-sidebar="sidebar"]');
      const menuVisible = Boolean(menu?.checkVisibility());
      const spinner = document.querySelector<HTMLElement>('div.h-screen.w-full.items-center.justify-center');
      const estado = `${menuVisible ? 'layout' : 'sin-layout'}${spinner?.checkVisibility() ? '+spinner-completo' : ''}`;
      if (estado !== previo) {
        previo = estado;
        cambios.push(estado);
      }
    };
    new MutationObserver(revisar).observe(document, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style', 'class', 'hidden'],
    });
  });

  const datos = page.waitForResponse(
    (r) => r.request().method() === 'POST' && ES_CONSULTA.test(new URL(r.url()).pathname)
  );
  await page.reload({ waitUntil: 'domcontentloaded' });
  await datos;
  await expect(page.getByText(/Total:\s*\d+/).first()).toBeVisible();

  const cambios = await page.evaluate(() => (window as unknown as { __layout: string[] }).__layout);
  // Una vez visible, el layout no se oculta ni lo tapa el spinner de pantalla completa.
  const desdeLayout = cambios.slice(cambios.indexOf('layout'));
  expect(cambios).toContain('layout');
  expect(desdeLayout).toEqual(['layout']);
  await contexto.close();
});
