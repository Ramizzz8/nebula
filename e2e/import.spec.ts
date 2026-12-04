import { expect, test } from '@playwright/test'
import JSZip from 'jszip'
import { claudeConversationsJson, claudeMemories, claudeProject } from '../src/test/fixtures/claude'

async function zip(name: string, entries: Record<string, unknown>) {
  const z = new JSZip()
  for (const [path, value] of Object.entries(entries)) z.file(path, JSON.stringify(value))
  return {
    name,
    mimeType: 'application/zip',
    buffer: await z.generateAsync({ type: 'nodebuffer' }),
  }
}

test('importar la exportación de Claude y leer una nota', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Importar conversaciones' }).click()
  const dialog = page.getByRole('dialog', { name: 'Importar conversaciones' })

  await dialog
    .getByLabel('Ficheros de exportación')
    .setInputFiles([
      await zip('conversations-000.zip', { 'conversations.json': claudeConversationsJson() }),
      await zip('projects-000.zip', { 'projects/p.json': claudeProject() }),
      await zip('memories-000.zip', { 'memories/m.json': claudeMemories() }),
      await zip('light_metadata-000.zip', { 'users.json': [] }),
    ])

  await expect(dialog.getByText('Datos de cuenta de Claude (no se leen)')).toBeVisible()
  await expect(
    dialog.getByText(/3 conversaciones · 4 memorias · 1 proyecto · 2 documentos/),
  ).toBeVisible()
  await dialog.getByRole('button', { name: 'Importar 10 notas' }).click()

  await expect(page.getByText(/Importación hecha: 10 nuevas/)).toBeVisible()
  await page.getByRole('button', { name: 'Lista', exact: true }).click()
  await page.getByRole('button', { name: /Configurar CORS en Flask/ }).click()
  const reader = page.getByRole('article', { name: 'Configurar CORS en Flask' })
  await expect(reader).toContainText('from flask_cors import CORS')
  await expect(reader).toContainText('Herramientas: web_search ×2')

  // Reimportar lo mismo: todo "Sin cambios", nada que importar
  await page.getByRole('button', { name: 'Importar', exact: true }).click()
  await page
    .getByLabel('Ficheros de exportación')
    .setInputFiles([await zip('c.zip', { 'conversations.json': claudeConversationsJson() })])
  await expect(page.getByRole('button', { name: 'Importar 0 notas' })).toBeDisabled()
})
