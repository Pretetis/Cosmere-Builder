// Testes de fumaça do site (Playwright). O site não tem build: um servidor HTTP
// estático serve a pasta e os testes abrem o index.html num Chromium sem janela.
//   npm test                 → roda tudo
//   npx playwright test --ui → modo interativo
const { defineConfig, devices } = require('@playwright/test');

const PORT = 8099;

module.exports = defineConfig({
  testDir: 'tests',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  // Um navegador por vez: o WebGL por software não aguenta dois em paralelo
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    viewport: { width: 1280, height: 800 },
    trace: 'retain-on-failure',
    // O service worker (offline) baixa o site todo em cada teste: só o teste do PWA liga
    serviceWorkers: 'block',
  },
  projects: [
    // WebGL por software: a árvore 3D (Three.js) roda sem placa de vídeo
    { name: 'chromium', use: { ...devices['Desktop Chrome'], launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } } },
  ],
  webServer: {
    command: `python tests/server.py ${PORT}`,
    url: `http://127.0.0.1:${PORT}/index.html`,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
