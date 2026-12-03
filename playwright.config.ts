import { defineConfig } from '@playwright/test'

/**
 * Tests end-to-end. Usan el Chrome instalado en el sistema (channel: 'chrome')
 * para no descargar navegadores aparte, y su propio servidor en un puerto
 * reservado (5199) para no chocar con otros servidores de desarrollo.
 * `--bypass-lock`: Vite 8 se niega a arrancar dos servidores del mismo
 * proyecto, y aquí queremos poder lanzar los e2e con `npm run dev` abierto.
 */
const PORT = 5199

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: 'chrome',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npx vite --port ${PORT} --strictPort --bypass-lock`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
  },
})
