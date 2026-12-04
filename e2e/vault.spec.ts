import { expect, test } from '@playwright/test'
import JSZip from 'jszip'
import { claudeConversationsJson } from '../src/test/fixtures/claude'

async function conversationsZip() {
  const z = new JSZip()
  z.file('conversations.json', JSON.stringify(claudeConversationsJson()))
  return {
    name: 'conversations-000.zip',
    mimeType: 'application/zip',
    buffer: await z.generateAsync({ type: 'nodebuffer' }),
  }
}

test('las notas siguen tras recargar, se exportan en ZIP y se pueden borrar', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Importar conversaciones' }).click()
  await page.getByLabel('Ficheros de exportación').setInputFiles([await conversationsZip()])
  await page.getByRole('button', { name: 'Importar 3 notas' }).click()
  await page.getByRole('button', { name: 'Lista', exact: true }).click()
  await expect(page.getByRole('button', { name: /Configurar CORS en Flask/ })).toBeVisible()

  // Recargar: IndexedDB las conserva (y se recuerda la vista de lista)
  await page.reload()
  await expect(page.getByRole('button', { name: /Configurar CORS en Flask/ })).toBeVisible()

  // Exportar el vault en ZIP y comprobar su contenido
  await page.getByRole('button', { name: 'Vault' }).click()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Descargar ZIP' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/^nebula-vault-\d{4}-\d{2}-\d{2}\.zip$/)
  const zip = await JSZip.loadAsync(
    await (await download.createReadStream()).toArray().then((c) => Buffer.concat(c)),
  )
  const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir)
  expect(names).toContain('Nebula vault/Nebula/index.md')
  expect(names).toContain('Nebula vault/AI Chats/Claude/2026-11-05 Configurar CORS en Flask.md')
  expect(names).toHaveLength(4)

  // Borrar todos los datos y comprobar que tras recargar no queda nada
  await page.getByRole('button', { name: 'Borrar todos mis datos' }).click()
  await page.getByRole('button', { name: 'Sí, borrar todo' }).click()
  await expect(page.getByText(/Se han borrado todos tus datos/)).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Importar conversaciones' })).toBeVisible()
})
