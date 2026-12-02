import { defineConfig, devices } from '@playwright/test';

/**
 * E2E contra un ambiente ya publicado (por defecto pruebas: http://192.168.4.2:5073).
 * No levanta servidor. Uso: npx playwright test -c playwright.pruebas.config.ts tests/catalogos-cxp.spec.ts
 * Otro ambiente: E2E_BASE_URL=http://localhost:5173 npx playwright test -c playwright.pruebas.config.ts ...
 */
export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  timeout: 120_000,
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://192.168.4.2:5073',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel: 'chrome' } }],
});
