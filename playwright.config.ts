import { defineConfig } from '@playwright/test'

/**
 * Tests end-to-end. Usan el Chrome instalado en el sistema (channel: 'chrome')
 * para no descargar navegadores aparte.
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:5180',
    channel: 'chrome',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run dev -- --port 5180 --strictPort',
    url: 'http://localhost:5180',
    // Vite 8 no permite dos servidores del mismo proyecto: se reutiliza el de desarrollo si está abierto.
    reuseExistingServer: !process.env.CI,
  },
})
