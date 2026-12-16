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

async function sembrarCookies(page: Page, nombres: string[]) {
  await page.context().addCookies(nombres.map((name) => ({ name, value: '1', url: URL_PREVIEW! })));
}

async function cookies(page: Page): Promise<string[]> {
  return (await page.context().cookies()).map((c) => c.name);
}

const cargas = (page: Page) => page.evaluate(() => Number(sessionStorage.getItem('__cargas')));
const leer = (page: Page, clave: string) => page.evaluate((c) => localStorage.getItem(c), clave);

test.describe('Limpieza de caché de usuarios', () => {
  test('un navegador sin época guardada limpia al arrancar y conserva la lista blanca', async ({
    page,
  }) => {
    await prepararPagina(page, { 'x-temporal': 'viejo', 'table-configs': '{"prueba":1}' }, 5);
    await sembrarCookies(page, ['x-cookie-temporal', 'sidebar_state']);

    await page.goto('/');

    await expect.poll(() => leer(page, CLAVE_EPOCA), { timeout: 15_000 }).toBe('5');
    await expect.poll(() => cargas(page)).toBe(2);
    await expect.poll(() => leer(page, 'x-temporal')).toBeNull();
    expect(await leer(page, 'table-configs')).toBe('{"prueba":1}');
    // Cookies: se borran todas menos la de la interfaz (barra lateral).
    await expect.poll(() => cookies(page)).not.toContain('x-cookie-temporal');
    expect(await cookies(page)).toContain('sidebar_state');

    // Sin recargas en bucle.
    await page.waitForTimeout(2_000);
    expect(await cargas(page)).toBe(2);
  });

  test('con solo una cookie temporal también limpia y recarga', async ({ page }) => {
    await prepararPagina(page, {}, 6);
    await sembrarCookies(page, ['x-cookie-temporal']);

    await page.goto('/');

    await expect.poll(() => leer(page, CLAVE_EPOCA), { timeout: 15_000 }).toBe('6');
    await expect.poll(() => cargas(page)).toBe(2);
    await expect.poll(() => cookies(page)).not.toContain('x-cookie-temporal');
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

test.describe('Formas de enviar la limpieza a quien tiene sesión abierta', () => {
  interface Servidor {
    epoca: number;
    programada: { idCacheLimpiezaProgramada: number; fechaProgramada: string } | null;
    cierre?: { epoca: number; fecha: string };
  }

  async function abrirHub(page: Page): Promise<Servidor> {
    const servidor: Servidor = { epoca: 0, programada: null };
    await prepararPagina(
      page,
      {
        accessToken: 'sesion.de.prueba',
        user: JSON.stringify({ id: 2, username: 'prueba', nombre: 'Persona Prueba', roles: [], permisos: [] }),
        empresa: JSON.stringify({ idEmpresa: 1, nombre: 'Prueba' }),
        sucursal: JSON.stringify({ idSucursal: 1, idEmpresa: 1, nombre: 'Prueba' }),
      },
      0,
    );
    const responder = (patron: string, data: () => unknown) =>
      page.route(patron, (ruta) => ruta.fulfill({ json: { success: true, message: '', data: data() } }));
    await responder('**/api/profile', () => ({ permissions: [], puedeSeleccionarEmpresas: false, detalle: {} }));
    await page.route('**/api/auth/sse-ticket', (ruta) => ruta.fulfill({ json: { ticket: 'ticket' } }));
    await responder('**/api/configuracion/cache/sincronizar', () => ({ ...servidor, reiniciar: false }));
    await page.addInitScript(() => {
      const ventana = window as unknown as Record<string, unknown>;
      ventana.SharedWorker = undefined;
      class CanalSimulado extends EventTarget {
        readyState = 1;
        onopen: (() => void) | null = null;
        onerror: (() => void) | null = null;
        constructor(url: string) {
          super();
          if (!String(url).includes('/auth/sse')) return;
          ventana.__emitir = (tipo: string, datos: unknown) =>
            this.dispatchEvent(new MessageEvent(tipo, { data: JSON.stringify(datos) }));
          setTimeout(() => this.onopen?.());
        }
        close() {
          this.readyState = 2;
        }
      }
      ventana.EventSource = CanalSimulado;
    });
    await page.goto('/');
    await page.waitForURL('**/hub');
    await page.waitForFunction(() => '__emitir' in window);
    await expect(page.getByRole('heading', { name: 'Aplicaciones' })).toBeVisible();
    await page.evaluate(() => localStorage.setItem('x-temporal', 'viejo'));
    return servidor;
  }

  const emitir = (page: Page, tipo: string, datos: object) =>
    page.evaluate(
      ([t, d]) => (window as unknown as { __emitir: (t: unknown, d: unknown) => void }).__emitir(t, d),
      [tipo, datos] as const,
    );

  const ordenar = (page: Page, servidor: Servidor, epoca: number, extra: object) => {
    servidor.epoca = epoca;
    servidor.programada = null;
    return emitir(page, 'cache.limpiar', { epoca, alcance: 'usuario', ...extra });
  };

  const navegar = (page: Page, ruta: string) =>
    page.evaluate((r) => {
      window.history.pushState({}, '', r);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }, ruta);

  const aviso = (page: Page) => page.getByRole('status').filter({ hasText: 'interfaz' });

  async function esperarRecargaLimpia(page: Page, total: number) {
    await expect.poll(() => cargas(page).catch(() => 0), { timeout: 15_000 }).toBe(total);
    await expect.poll(() => leer(page, 'x-temporal').catch(() => 'viejo')).toBeNull();
  }

  async function esperarLimpieza(page: Page, epoca: string) {
    await esperarRecargaLimpia(page, 2);
    expect(await leer(page, CLAVE_EPOCA)).toBe(epoca);
  }

  test('el aviso no recarga y «Esperar» se respeta hasta que la persona actualiza', async ({ page }) => {
    const servidor = await abrirHub(page);
    await ordenar(page, servidor, 8, { modo: 'aviso' });
    await expect(aviso(page)).toBeVisible();

    await aviso(page).getByRole('button', { name: 'Esperar a que yo actualice' }).click();
    await expect(aviso(page)).toHaveCount(0);
    await navegar(page, '/perfil');
    await page.waitForTimeout(1_500);
    expect(await cargas(page)).toBe(1);
    expect(await leer(page, 'x-temporal')).toBe('viejo');

    await page.goto('/');
    await expect.poll(() => leer(page, 'x-temporal').catch(() => 'viejo'), { timeout: 15_000 }).toBeNull();
    expect(await leer(page, CLAVE_EPOCA)).toBe('8');
  });

  test('«Actualizar ahora» limpia en ese momento', async ({ page }) => {
    const servidor = await abrirHub(page);
    await ordenar(page, servidor, 9, { modo: 'aviso' });
    await aviso(page).getByRole('button', { name: 'Actualizar ahora' }).click();
    await esperarLimpieza(page, '9');
  });

  test('un aviso sin respuesta se aplica al cambiar de pantalla', async ({ page }) => {
    const servidor = await abrirHub(page);
    await ordenar(page, servidor, 10, { modo: 'aviso' });
    await expect(aviso(page)).toBeVisible();
    await navegar(page, '/perfil');
    await esperarLimpieza(page, '10');
  });

  test('la limpieza inmediata no espera aunque la persona esté usando la página', async ({ page }) => {
    const servidor = await abrirHub(page);
    await page.mouse.click(600, 600);
    await page.keyboard.type('capturando');
    await ordenar(page, servidor, 11, { modo: 'inmediata' });
    await esperarLimpieza(page, '11');
  });

  test('quien se adelanta a la programada no se vuelve a recargar a la hora', async ({ page }) => {
    const servidor = await abrirHub(page);
    servidor.programada = { idCacheLimpiezaProgramada: 70, fechaProgramada: '2099-12-16T18:00:00' };
    await emitir(page, 'cache.programada', {});
    await expect(aviso(page)).toContainText('16 de diciembre a las 18:00');
    expect(await cargas(page)).toBe(1);

    await aviso(page).getByRole('button', { name: 'Actualizar ahora' }).click();
    await esperarRecargaLimpia(page, 2);
    await page.waitForFunction(() => '__emitir' in window);
    await page.waitForTimeout(1_500);
    await expect(aviso(page)).toHaveCount(0);

    await page.evaluate(() => localStorage.setItem('x-temporal', 'nuevo'));
    await ordenar(page, servidor, 12, { modo: 'inmediata', idProgramada: 70 });
    await page.waitForTimeout(1_500);
    expect(await cargas(page)).toBe(2);
    expect(await leer(page, 'x-temporal')).toBe('nuevo');
    expect(await leer(page, CLAVE_EPOCA)).toBe('12');

    await ordenar(page, servidor, 13, { modo: 'inmediata', idProgramada: 71 });
    await esperarRecargaLimpia(page, 3);
  });

  test('cerrar la sesión saca a la persona y borra todo lo del navegador', async ({ page }) => {
    await abrirHub(page);
    await sembrarCookies(page, ['sidebar_state', 'x-cookie-temporal']);
    await page.evaluate(async () => {
      localStorage.setItem('table-configs', '{"prueba":1}');
      sessionStorage.setItem('x-de-la-pestana', '1');
      await new Promise<void>((listo, fallo) => {
        const solicitud = indexedDB.open('lefarma-telemetria');
        solicitud.onerror = () => fallo(solicitud.error);
        solicitud.onsuccess = () => {
          const bd = solicitud.result;
          const tx = bd.transaction('pendientes', 'readwrite');
          tx.objectStore('pendientes').add({ creadoEn: Date.now(), evento: { marca: 'x-telemetria' } });
          tx.oncomplete = () => {
            bd.close();
            listo();
          };
        };
      });
    });
    await page.mouse.click(600, 600);
    await page.keyboard.type('capturando');

    const cierre = { epoca: 14, fecha: new Date().toISOString() };
    await emitir(page, 'cache.limpiar', { epoca: 14, alcance: 'usuario', modo: 'sesion', cierre });

    await page.waitForURL(/\/login/);
    const claves = await page.evaluate(() => Object.keys(localStorage));
    for (const clave of ['accessToken', 'user', 'empresa', 'sucursal', 'x-temporal', 'table-configs']) {
      expect(claves).not.toContain(clave);
    }
    expect(await leer(page, CLAVE_EPOCA)).toBe('14');
    expect(await page.evaluate(() => sessionStorage.getItem('x-de-la-pestana'))).toBeNull();
    await expect.poll(() => cookies(page)).toEqual([]);
    const marcas = await page.evaluate(
      () =>
        new Promise<string>((listo) => {
          const solicitud = indexedDB.open('lefarma-telemetria');
          solicitud.onsuccess = () => {
            const bd = solicitud.result;
            if (!bd.objectStoreNames.contains('pendientes')) return listo('[]');
            const todos = bd.transaction('pendientes').objectStore('pendientes').getAll();
            todos.onsuccess = () => listo(JSON.stringify(todos.result));
          };
        }),
    );
    expect(marcas).not.toContain('x-telemetria');
  });

  test('quien ya volvió a entrar conserva su sesión nueva y pierde lo demás, una sola vez', async ({ page }) => {
    const servidor = await abrirHub(page);
    const carga = Buffer.from(JSON.stringify({ iat: Math.floor(Date.now() / 1000) })).toString('base64url');
    const token = `x.${carga}.x`;
    await page.evaluate((t) => {
      localStorage.setItem('accessToken', t);
      localStorage.setItem('table-configs', '{"prueba":1}');
    }, token);
    let recargas = 0;
    page.on('load', () => (recargas += 1));

    servidor.epoca = 15;
    servidor.cierre = { epoca: 15, fecha: new Date(Date.now() - 60_000).toISOString() };
    await emitir(page, 'cache.programada', {});

    await expect.poll(() => leer(page, CLAVE_EPOCA).catch(() => null), { timeout: 15_000 }).toBe('15');
    await expect.poll(() => leer(page, 'table-configs').catch(() => '')).toBeNull();
    await page.waitForTimeout(2_000);
    expect(await leer(page, 'accessToken')).toBe(token);
    expect(page.url()).not.toContain('/login');
    expect(recargas).toBe(1);
  });

  test('si la sesión se cerró mientras no estaba, al abrir se borra todo y queda en el login', async ({ page }) => {
    await abrirHub(page);
    await page.evaluate(() => localStorage.setItem('table-configs', '{"prueba":1}'));
    await page.route('**/api/configuracion/cache/sincronizar', (ruta) =>
      ruta.fulfill({
        status: 401,
        headers: { 'X-Cierre-Sesion': `18 ${new Date().toISOString()}` },
        json: {},
      }),
    );

    await page.reload();

    await page.waitForURL(/\/login/);
    const claves = await page.evaluate(() => Object.keys(localStorage));
    for (const clave of ['accessToken', 'user', 'empresa', 'sucursal', 'x-temporal', 'table-configs']) {
      expect(claves).not.toContain(clave);
    }
    expect(await leer(page, CLAVE_EPOCA)).toBe('18');
  });

  test('el cierre para todos llega sin sesión y borra también la sesión anterior', async ({ page }) => {
    await prepararPagina(page, { empresa: '{"idEmpresa":1}', 'table-configs': '{"prueba":1}' }, 0);
    const cierre = { epoca: 16, fecha: new Date().toISOString() };
    await page.route('**/api/version', (ruta) => ruta.fulfill({ json: { epocaCache: 17, cierre } }));

    await page.goto('/');

    await expect.poll(() => leer(page, CLAVE_EPOCA), { timeout: 15_000 }).toBe('17');
    await expect.poll(() => leer(page, 'empresa')).toBeNull();
    expect(await leer(page, 'table-configs')).toBeNull();
  });
});
