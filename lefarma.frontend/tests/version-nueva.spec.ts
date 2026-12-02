import { test, expect, type Page } from '@playwright/test';

const USUARIO = '54';
const PASSWORD = 'tt01tt';

async function entrar(page: Page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="text"]').fill(USUARIO);
  await page.locator('button[type="submit"]').click();
  const password = page.locator('input[type="password"]');
  await expect(password).toBeVisible({ timeout: 15_000 });
  await password.fill(PASSWORD);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/\/dashboard|\/hub/, { timeout: 30_000 });
  await page.waitForTimeout(1_500);
}

async function navegarSinRecargar(page: Page, ruta: string) {
  await page.evaluate((destino) => {
    window.history.pushState({}, '', destino);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, ruta);
}

async function marcarPagina(page: Page) {
  await page.evaluate(() => {
    (window as unknown as { __sinRecargar?: boolean }).__sinRecargar = true;
  });
}

async function paginaSinRecargar(page: Page) {
  return page.evaluate(
    () => (window as unknown as { __sinRecargar?: boolean }).__sinRecargar === true
  );
}

test.describe('Versión nueva publicada', () => {
  test('al detectar otra versión del API recarga en la siguiente navegación, una sola vez', async ({
    page,
  }) => {
    await entrar(page);

    await page.route('**/api/version', (ruta) =>
      ruta.fulfill({ json: { version: '9.9.9-e2e' } })
    );
    await marcarPagina(page);

    const consulta = page.waitForRequest('**/api/version');
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await consulta;
    await page.waitForTimeout(500);
    expect(await paginaSinRecargar(page)).toBe(true);

    const recarga = page.waitForEvent('load');
    await navegarSinRecargar(page, '/rh/dashboard');
    await recarga;
    expect(await paginaSinRecargar(page)).toBe(false);
    expect(
      await page.evaluate(() => sessionStorage.getItem('lefarma:recarga-por-version'))
    ).toBe('9.9.9-e2e');

    await page.waitForTimeout(1_500);
    await marcarPagina(page);
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForTimeout(1_000);
    await navegarSinRecargar(page, '/hub');
    await page.waitForTimeout(2_000);
    expect(await paginaSinRecargar(page)).toBe(true);
  });

  test('si un archivo de la versión anterior ya no existe, recarga y muestra la pantalla', async ({
    page,
  }) => {
    await entrar(page);

    let rechazados = 0;
    await page.route('**/assets/*.js', async (ruta) => {
      if (rechazados === 0) {
        rechazados += 1;
        await ruta.fulfill({ status: 404, body: '' });
        return;
      }
      await ruta.continue();
    });
    await marcarPagina(page);

    const recarga = page.waitForEvent('load', { timeout: 30_000 });
    await navegarSinRecargar(page, '/rh/dashboard');
    await recarga;

    expect(rechazados).toBe(1);
    expect(await paginaSinRecargar(page)).toBe(false);
    await expect(page.getByText('Mis pendientes')).toBeVisible({ timeout: 30_000 });
  });
});
