import { defineConfig, devices } from '@playwright/test';

/**
 * Testes de ponta a ponta das telas (Food + Rewards) sobre os builds estáticos,
 * com o Supabase simulado (nenhuma chamada real, nenhum pagamento ou mensagem).
 * Antes: builds de admin/restaurante (next build) e export web de cliente/motoboy (expo export → dist).
 */
const app = (name: string, dir: string, port: number) => ({
  command: `node serve.mjs ../../apps/${name}/${dir} ${port}`,
  port,
  reuseExistingServer: !process.env.CI,
});

export default defineConfig({
  testDir: 'tests',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    trace: 'off',
    screenshot: 'only-on-failure',
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
  },
  projects: [
    {
      name: 'cliente',
      testMatch: /cliente\..*spec\.ts/,
      use: { baseURL: 'http://localhost:4101', viewport: { width: 390, height: 844 } },
    },
    {
      name: 'motoboy',
      testMatch: /motoboy\..*spec\.ts/,
      use: { ...devices['Pixel 7'], baseURL: 'http://localhost:4102' },
    },
    {
      name: 'restaurante',
      testMatch: /restaurante\..*spec\.ts/,
      use: { baseURL: 'http://localhost:4103', viewport: { width: 1360, height: 900 } },
    },
    {
      name: 'admin',
      testMatch: /admin\..*spec\.ts/,
      use: { baseURL: 'http://localhost:4104', viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: [
    app('cliente', 'dist', 4101),
    app('motoboy', 'dist', 4102),
    app('restaurante', 'out', 4103),
    app('admin', 'out', 4104),
  ],
});
