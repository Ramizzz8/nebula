import { defineConfig } from 'vitest/config'

// Solo para `npm run check:real`: pasa el importador por los datos reales del usuario.
export default defineConfig({
  test: {
    include: ['scripts/real/**/*.real.test.ts'],
    environment: 'node',
    testTimeout: 120_000,
    // Mostrar el informe aunque el test pase.
    silent: false,
  },
})
