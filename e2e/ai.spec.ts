import { expect, test, type Route } from '@playwright/test'
import JSZip from 'jszip'
import { gptBranched, gptLinear } from '../src/test/fixtures/chatgpt'

/**
 * Flujo completo de IA contra un proveedor simulado (compatible con OpenAI):
 * conectar → probar (con error de clave y sin él) → elegir modelo →
 * enriquecer con estimación previa → aceptar un enlace sugerido.
 */
const API = 'https://ia.example.test/v1'
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}

async function fakeProvider(route: Route) {
  const req = route.request()
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
  if (req.headers().authorization)
    return route.fulfill({
      status: 401,
      headers: CORS,
      json: { error: { message: 'Invalid API key: clave-mala' } },
    })
  if (req.url().endsWith('/models'))
    return route.fulfill({ headers: CORS, json: { data: [{ id: 'mini-1' }] } })
  const body = req.postDataJSON() as { messages: { content: string }[] }
  const user = body.messages.at(-1)!.content
  const content = user.startsWith('Nota:')
    ? '{"related": [1]}'
    : 'Claro: {"summary": "Resumen de prueba sobre tag comun.", "tags": ["tag-comun"]}'
  return route.fulfill({
    headers: CORS,
    json: {
      choices: [{ message: { content } }],
      usage: { prompt_tokens: 100, completion_tokens: 10 },
    },
  })
}

test('conectar una IA, enriquecer y aceptar un enlace sugerido', async ({ page }) => {
  await page.route(`${API}/**`, fakeProvider)
  await page.goto('/')

  // Dos notas importadas.
  const z = new JSZip()
  z.file('conversations.json', JSON.stringify([gptLinear(), gptBranched()]))
  await page.getByRole('button', { name: 'Importar conversaciones' }).click()
  const importDialog = page.getByRole('dialog', { name: 'Importar conversaciones' })
  await importDialog.getByLabel('Ficheros de exportación').setInputFiles({
    name: 'chatgpt.zip',
    mimeType: 'application/zip',
    buffer: await z.generateAsync({ type: 'nodebuffer' }),
  })
  await importDialog.getByRole('button', { name: /^Importar \d+ notas$/ }).click()
  await page.getByRole('button', { name: 'Lista' }).click()

  // Conexión personalizada.
  await page.getByRole('button', { name: 'Conexiones de IA' }).click()
  const ai = page.getByRole('dialog', { name: 'Conexiones de IA' })
  await ai.getByRole('button', { name: 'Añadir conexión' }).click()
  const form = page.getByRole('dialog', { name: 'Conectar una IA' })
  await form.locator('input[value="custom"]').check()
  await form.getByLabel('URL base').fill(API)

  // Clave mala: error claro y sin la clave en el mensaje.
  await form.getByLabel('Clave de API (opcional)').fill('clave-mala')
  await form.getByRole('button', { name: 'Probar conexión' }).click()
  const error = form.getByRole('alert')
  await expect(error).toContainText('La clave no es válida')
  await expect(error).not.toContainText('clave-mala')

  await form.getByLabel('Clave de API (opcional)').fill('')
  await form.getByRole('button', { name: 'Probar conexión' }).click()
  await expect(form.getByText('Conexión correcta: 1 modelo disponible.')).toBeVisible()
  // Con un solo modelo se elige solo.
  await expect(form.getByRole('combobox', { name: 'Resúmenes, etiquetas y enlaces' })).toHaveValue(
    'mini-1',
  )
  await form.getByRole('button', { name: 'Guardar conexión' }).click()
  await expect(page.getByRole('dialog', { name: 'Conexiones de IA' })).toContainText(
    'Personalizado',
  )
  await page.keyboard.press('Escape')

  // Estimación antes de empezar (sin precios publicados → no se puede estimar en dólares).
  await page.getByRole('button', { name: 'Enriquecer con IA' }).click()
  const enrich = page.getByRole('dialog', { name: 'Enriquecer notas con IA' })
  await expect(enrich.getByRole('region', { name: 'Estimación' })).toContainText(
    'no se puede estimar',
  )
  await enrich.getByRole('button', { name: 'Empezar (2 notas)' }).click()
  await expect(enrich.getByText('Terminado')).toBeVisible()
  await expect(enrich.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100')
  await expect(enrich).toContainText('400 tokens de entrada')

  // Revisar la sugerencia desde la nota y aceptarla.
  await enrich
    .getByRole('region', { name: 'Enlaces sugeridos' })
    .getByRole('button', { name: /^Receta de pan: masa madre/ })
    .click()
  const reader = page.getByRole('article', { name: 'Receta de pan: masa madre' })
  await expect(reader).toContainText('Resumen de prueba sobre tag comun.')
  await expect(reader.getByRole('listitem').filter({ hasText: '#tag-comun' })).toBeVisible()
  const suggestions = reader.getByRole('region', { name: 'Enlaces sugeridos por la IA' })
  await suggestions.getByRole('button', { name: /^Aceptar enlace a/ }).click()
  await expect(suggestions).toBeHidden()
  const related = reader.getByRole('region', { name: 'Notas relacionadas' })
  await expect(related).toBeVisible()
  await expect(reader.locator('.markdown')).not.toContainText('Notas relacionadas')

  // Un enlace aceptado se puede quitar.
  await related.getByRole('button', { name: /^Quitar enlace a/ }).click()
  await expect(related).toBeHidden()

  // Recargar: la conexión y el enriquecimiento siguen ahí.
  await page.reload()
  await page.getByRole('button', { name: 'Conexiones de IA' }).click()
  await expect(page.getByRole('dialog', { name: 'Conexiones de IA' })).toContainText(
    'resúmenes: mini-1',
  )
  await page.keyboard.press('Escape')

  // Rehacer solo las ya enriquecidas.
  await page.getByRole('button', { name: 'Enriquecer con IA' }).click()
  const again = page.getByRole('dialog', { name: 'Enriquecer notas con IA' })
  await expect(again.getByText('Todas tus notas están enriquecidas.')).toBeVisible()
  await again.getByRole('radio', { name: /^Rehacer las ya enriquecidas \(2\)/ }).check()
  await again.getByRole('button', { name: 'Empezar (2 notas)' }).click()
  await expect(again.getByText('Terminado')).toBeVisible()
  await expect(again.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100')
})
