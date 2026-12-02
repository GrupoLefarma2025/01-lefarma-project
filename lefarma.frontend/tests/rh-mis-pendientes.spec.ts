import { test, expect, type Response } from '@playwright/test';

const USUARIO = '54';
const PASSWORD = 'tt01tt';

test.describe('RH: tablero de inicio', () => {
  test('carga Mis pendientes sin consultas repetidas y con el listado en menos de 2 s', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.locator('input[type="text"]').fill(USUARIO);
    await page.locator('button[type="submit"]').click();
    const password = page.locator('input[type="password"]');
    await expect(password).toBeVisible({ timeout: 15_000 });
    await password.fill(PASSWORD);
    await page.locator('button[type="submit"]').click();
    await page.waitForURL(/\/dashboard|\/hub/, { timeout: 30_000 });

    const incidencias: string[] = [];
    page.on('request', (request) => {
      if (request.method() === 'GET' && request.url().includes('/rh/mis-incidencias-checado')) {
        incidencias.push(request.url());
      }
    });

    const inicio = Date.now();
    const listado = page.waitForResponse(
      (response: Response) =>
        response.request().method() === 'GET' &&
        /\/api\/solicitudes-personal\?/.test(response.url()) &&
        response.url().includes('verTodas=false'),
      { timeout: 30_000 }
    );
    await page.goto('/rh/dashboard', { waitUntil: 'domcontentloaded' });
    const respuesta = await listado;
    const duracion = Date.now() - inicio;

    expect(respuesta.status()).toBe(200);
    const cuerpo = await respuesta.json();
    expect(cuerpo.success).toBe(true);
    expect(Array.isArray(cuerpo.data.items)).toBe(true);
    expect(cuerpo.data.totalCount).toBeGreaterThanOrEqual(cuerpo.data.items.length);

    await expect(page.getByText('Mis pendientes')).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(3_000);
    expect(incidencias.length).toBeGreaterThan(0);

    const timing = respuesta.request().timing();
    const servidor = timing.responseEnd > 0 ? timing.responseEnd - timing.requestStart : duracion;
    console.log(`[rh] solicitudes-personal: ${Math.round(servidor)} ms; incidencias: ${incidencias.length}`);
    expect(servidor).toBeLessThan(2_000);

    const porUrl = new Map<string, number>();
    for (const url of incidencias) porUrl.set(url, (porUrl.get(url) ?? 0) + 1);
    for (const [url, veces] of porUrl) expect(veces, url).toBe(1);
  });
});
