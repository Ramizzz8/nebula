import { expect, test } from '@playwright/test'
import JSZip from 'jszip'
import { claudeProject } from '../src/test/fixtures/claude'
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

test('ChatGPT + proyecto: buscar, leer, navegar por [[enlaces]] y backlinks', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Importar conversaciones' }).click()
  const dialog = page.getByRole('dialog', { name: 'Importar conversaciones' })
  await dialog.getByLabel('Ficheros de exportación').setInputFiles([
    await zip('chatgpt.zip', {
      'conversations-000.json': [gptLinear(), gptBranched()],
      'user.json': { email: 'x' },
    }),
    await zip('projects-000.zip', { 'projects/p.json': claudeProject() }),
  ])
  await expect(dialog.getByText('Conversaciones de ChatGPT (2 conversaciones)')).toBeVisible()
  await dialog.getByRole('button', { name: /^Importar \d+ notas$/ }).click()

  // Búsqueda con Ctrl+K, sin tildes, y Enter abre la nota.
  await page.keyboard.press('Control+k')
  const box = page.getByRole('combobox', { name: 'Buscar en tu memoria' })
  await expect(box).toBeFocused()
  await box.fill('alimentarla')
  const results = page.getByRole('listbox', { name: 'Resultados' })
  await expect(results.getByRole('option')).toHaveCount(1)
  await expect(results.locator('mark').first()).toHaveText(/alimentarla/i)
  await box.press('Enter')
  const reader = page.getByRole('article', { name: 'Receta de pan: masa madre' })
  await expect(reader).toContainText('le falta fuerza a la masa madre')
  await expect(reader.getByRole('link', { name: 'https://pan.example/guia' })).toBeVisible()

  // Proyecto: su índice enlaza a sus documentos.
  await box.fill('tienda')
  await results
    .getByRole('option', { name: /Tienda online/ })
    .first()
    .click()
  const project = page.getByRole('article', { name: 'Tienda online' })
  await project.locator('.markdown').getByRole('button').first().click()
  await expect(page.getByRole('button', { name: /Volver a «Tienda online»/ })).toBeVisible()
  const incoming = page.getByRole('region', { name: 'Enlaces entrantes' })
  await expect(incoming.getByRole('button', { name: 'Tienda online' })).toBeVisible()
  await page.getByRole('button', { name: /Volver a «Tienda online»/ }).click()
  await expect(page.getByRole('article', { name: 'Tienda online' })).toBeVisible()
})
