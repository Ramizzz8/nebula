import { expect, test } from '@playwright/test'
import JSZip from 'jszip'
import { claudeConversationsJson, claudeMemories, claudeProject } from '../src/test/fixtures/claude'
import { gptBranched, gptLinear } from '../src/test/fixtures/chatgpt'

async function zip(name: string, entries: Record<string, unknown>) {
  const z = new JSZip()
  for (const [path, value] of Object.entries(entries)) z.file(path, JSON.stringify(value))
  return {
    name,
    mimeType: 'application/zip',
    buffer: await z.generateAsync({ type: 'nodebuffer' }),
  }
}

test('bienvenida con logo de partículas y galaxia con constelaciones', async ({ page }) => {
  await page.goto('/')
  // Bienvenida: el logo es un canvas decorativo; el texto y los botones siguen accesibles.
  await expect(page.locator('main canvas')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Nebula', level: 1 })).toBeVisible()

  await page.getByRole('button', { name: 'Importar conversaciones' }).click()
  await page.getByLabel('Ficheros de exportación').setInputFiles([
    await zip('claude.zip', {
      'conversations.json': claudeConversationsJson(),
      'projects/p.json': claudeProject(),
      'memories/m.json': claudeMemories(),
    }),
    await zip('chatgpt.zip', { 'conversations-000.json': [gptLinear(), gptBranched()] }),
  ])
  await page.getByRole('button', { name: /^Importar \d+ notas$/ }).click()

  // Galaxia por defecto, descrita para lectores de pantalla.
  await expect(
    page.getByRole('img', { name: /Galaxia con 12 notas en 4 constelaciones/ }),
  ).toBeVisible()
  const legend = page.getByRole('navigation', { name: 'Constelaciones' })
  await expect(legend.getByRole('button', { name: /Conversaciones con Claude\s*3/ })).toBeVisible()
  await expect(legend.getByRole('button', { name: /Conversaciones con ChatGPT\s*2/ })).toBeVisible()
  await legend.getByRole('button', { name: /Proyectos/ }).click()
  await legend.getByRole('button', { name: 'Ver toda la galaxia' }).click()

  // Elegir una nota desde el buscador la abre también en la galaxia.
  await page.keyboard.press('Control+k')
  await page.getByRole('combobox').fill('alimentarla')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('article', { name: 'Receta de pan: masa madre' })).toBeVisible()

  // La vista elegida se recuerda al recargar.
  await page.getByRole('button', { name: 'Lista', exact: true }).click()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Lista', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.getByRole('button', { name: 'Galaxia', exact: true }).click()
  await expect(page.locator('main canvas')).toBeVisible()
})
