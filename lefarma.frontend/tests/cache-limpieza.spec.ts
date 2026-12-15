import { test, expect, type Page } from '@playwright/test';

/**
 * Limpieza de caché en el navegador (ADR configuracion 00003), en la pantalla de
 * login. La detección solo se activa en el build de producción, así que corre
 * contra `npm run build` servido con `npx vite preview`:
 *
 *   LEFARMA_PREVIEW_URL=http://localhost:4173 npx playwright test tests/cache-limpieza.spec.ts
 *
 * /api/version se responde desde la prueba: lo que se verifica es la decisión del
 * navegador (cuándo borra, qué conserva y cuándo recarga). Se entra por "/":
 * `vite preview` solo sirve el index en la raíz.
 */
const URL_PREVIEW = process.env.LEFARMA_PREVIEW_URL;
test.skip(!URL_PREVIEW, 'Requiere LEFARMA_PREVIEW_URL con el build de producción servido.');
test.use({ baseURL: URL_PREVIEW });

const CLAVE_EPOCA = 'lefarma:cache-epoca';

async function prepararPagina(
  page: Page,
  datos: Record<string, string>,
  epocaCache: number,
  demoraVersionMs = 0,
) {
  await page.route('**/api/**', (ruta) => ruta.fulfill({ status: 404, json: {} }));
  await page.route('**/api/version', async (ruta) => {
    if (demoraVersionMs > 0) await new Promise((r) => setTimeout(r, demoraVersionMs));
    // Sin "version": la prueba no depende de la versión del build.
    await ruta.fulfill({ json: { epocaCache } });
  });
  await page.addInitScript((semilla) => {
    const cargas = Number(sessionStorage.getItem('__cargas') ?? 0) + 1;
    sessionStorage.setItem('__cargas', String(cargas));
    if (cargas > 1) return;
    localStorage.clear();
    for (const [clave, valor] of Object.entries(semilla)) localStorage.setItem(clave, valor);
  }, datos);
}

const cargas = (page: Page) => page.evaluate(() => Number(sessionStorage.getItem('__cargas')));
const leer = (page: Page, clave: string) => page.evaluate((c) => localStorage.getItem(c), clave);

test.describe('Limpieza de caché de usuarios', () => {
  test('un navegador sin época guardada limpia al arrancar y conserva la lista blanca', async ({
    page,
  }) => {
    await prepararPagina(page, { 'x-temporal': 'viejo', 'viaticos.config': '{"prueba":1}' }, 5);

    await page.goto('/');

    await expect.poll(() => leer(page, CLAVE_EPOCA), { timeout: 15_000 }).toBe('5');
    await expect.poll(() => cargas(page)).toBe(2);
    expect(await leer(page, 'x-temporal')).toBeNull();
    expect(await leer(page, 'viaticos.config')).toBe('{"prueba":1}');

    // Sin recargas en bucle.
    await page.waitForTimeout(2_000);
    expect(await cargas(page)).toBe(2);
  });

  test('si este navegador ya aplicó la época no vuelve a limpiar', async ({ page }) => {
    await prepararPagina(page, { [CLAVE_EPOCA]: '5', 'x-temporal': 'vigente' }, 5);

    const version = page.waitForRequest('**/api/version');
    await page.goto('/');
    await version;
    await page.waitForTimeout(2_000);

    expect(await cargas(page)).toBe(1);
    expect(await leer(page, 'x-temporal')).toBe('vigente');
  });

  test('si la persona ya empezó a escribir, espera al siguiente cambio de pantalla', async ({
    page,
  }) => {
    await prepararPagina(page, { 'x-temporal': 'viejo' }, 7, 1_500);

    const version = page.waitForResponse('**/api/version');
    await page.goto('/');
    await page.locator('input').first().click();
    await page.keyboard.type('54');
    await version;
    await page.waitForTimeout(1_500);

    expect(await cargas(page)).toBe(1);
    expect(await leer(page, 'x-temporal')).toBe('viejo');

    const recarga = page.waitForEvent('load');
    await page.evaluate(() => {
      window.history.pushState({}, '', '/');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await recarga;

    await expect.poll(() => leer(page, CLAVE_EPOCA)).toBe('7');
    expect(await leer(page, 'x-temporal')).toBeNull();
  });
});
