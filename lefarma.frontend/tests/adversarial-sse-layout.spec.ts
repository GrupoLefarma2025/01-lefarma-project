import { test, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';

/**
 * Pruebas adversariales del SSE compartido (SharedWorker) y del layout. Solo navegan y leen.
 * Uso: npx playwright test -c playwright.pruebas.config.ts tests/adversarial-sse-layout.spec.ts
 *
 * Hallazgo que cubre: el id de suscriptor es `Date.now().toString(36)-contador` con el contador
 * por pestaña, y el worker indexa a los suscriptores solo por ese id. Si dos pestañas abren en el
 * mismo milisegundo (recarga simultánea, reconexión tras un corte del servidor) el worker pisa el
 * puerto de una con el de la otra: la pestaña pisada deja de recibir eventos y errores en silencio.
 */

const USUARIO = process.env.E2E_USUARIO ?? '54';
const PASSWORD = process.env.E2E_PASSWORD ?? 'tt01tt';

let estadoSesion: Awaited<ReturnType<BrowserContext['storageState']>>;

async function iniciarSesion(page: Page): Promise<void> {
  await page.goto('/cxp/login', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="text"]').first().fill(USUARIO);
  await page.locator('button[type="submit"]').click();
  await page.locator('input[type="password"]').fill(PASSWORD);
  await page.locator('button[type="submit"]').click();
  await page.getByRole('button', { name: 'Iniciar Sesión' }).click({ timeout: 20_000 });
  await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 30_000 });
}

test.beforeAll(async ({ browser }: { browser: Browser }) => {
  const contexto = await browser.newContext();
  const page = await contexto.newPage();
  await iniciarSesion(page);
  estadoSesion = await contexto.storageState();
  await contexto.close();
});

test('los ids de suscriptor al worker SSE no se repiten entre pestañas al recargar a la vez', async ({ browser }) => {
  const contexto = await browser.newContext({ storageState: estadoSesion });
  // Registra cada «abrir» que la pestaña manda al SharedWorker.
  await contexto.addInitScript(() => {
    const original = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function (mensaje: unknown, ...resto: unknown[]) {
      const m = mensaje as { tipo?: string; id?: string } | null;
      if (m?.tipo === 'abrir') console.log(`SSE-ABRIR ${m.id}`);
      // @ts-expect-error firma variable de postMessage
      return original.call(this, mensaje, ...resto);
    };
  });

  const N = 10;
  const paginas: Page[] = [];
  const aperturas: { pestana: number; id: string }[] = [];
  for (let i = 0; i < N; i++) {
    const page = await contexto.newPage();
    page.on('console', (m) => {
      const texto = m.text();
      if (texto.startsWith('SSE-ABRIR ')) aperturas.push({ pestana: i, id: texto.slice(10) });
    });
    paginas.push(page);
  }
  await Promise.all(paginas.map((p) => p.goto('/cxp/catalogos/empresas', { waitUntil: 'domcontentloaded' })));
  await paginas[0].waitForTimeout(4_000);

  for (let ronda = 0; ronda < 5; ronda++) {
    await Promise.all(paginas.map((p) => p.reload({ waitUntil: 'domcontentloaded' })));
    await paginas[0].waitForTimeout(3_000);
  }

  const pestanasPorId = new Map<string, Set<number>>();
  for (const { pestana, id } of aperturas) {
    const conjunto = pestanasPorId.get(id) ?? new Set<number>();
    conjunto.add(pestana);
    pestanasPorId.set(id, conjunto);
  }
  const repetidos = [...pestanasPorId.entries()]
    .filter(([, pestanas]) => pestanas.size > 1)
    .map(([id, pestanas]) => `${id} en pestañas ${[...pestanas].join(',')}`);

  expect(aperturas.length).toBeGreaterThan(N);
  expect(repetidos).toEqual([]);
  await contexto.close();
});

test('al recargar, el menú lateral no desaparece después de aparecer', async ({ browser }) => {
  const contexto = await browser.newContext({ storageState: estadoSesion });
  // Chunks lentos para agrandar la ventana en la que actúa el Suspense del layout.
  await contexto.route(/\/assets\/.*\.js$/, async (route) => {
    if (/\/assets\/index-/.test(route.request().url())) return route.continue();
    await new Promise((r) => setTimeout(r, 1_000));
    return route.continue();
  });
  await contexto.addInitScript(() => {
    const cambios: string[] = [];
    (window as unknown as { __menu: string[] }).__menu = cambios;
    let visible = false;
    const revisar = () => {
      const ahora = Boolean(document.querySelector('[data-sidebar="sidebar"]'));
      if (ahora !== visible) {
        visible = ahora;
        cambios.push(ahora ? 'aparece' : 'desaparece');
      }
      requestAnimationFrame(revisar);
    };
    requestAnimationFrame(revisar);
  });
  const page = await contexto.newPage();
  for (const ruta of ['/cxp/catalogos/proveedores', '/cxp/dashboard']) {
    await page.goto(ruta, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(6_000);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(6_000);
    const cambios = await page.evaluate(() => (window as unknown as { __menu: string[] }).__menu);
    expect(cambios, ruta).toEqual(['aparece']);
  }
  await contexto.close();
});
