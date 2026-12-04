/**
 * Lee un flujo Server-Sent Events y devuelve el contenido de cada `data:`.
 * Ignora comentarios (líneas que empiezan por ":", OpenRouter manda alguno
 * para mantener viva la conexión) y termina con `[DONE]`.
 */
export async function* readSse(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let cut: number
      while ((cut = buffer.search(/\r?\n\r?\n/)) >= 0) {
        const event = buffer.slice(0, cut)
        buffer = buffer.slice(cut).replace(/^\r?\n\r?\n/, '')
        const data = dataOf(event)
        if (data === undefined) continue
        if (data === '[DONE]') return
        yield data
      }
    }
    const data = dataOf(buffer)
    if (data !== undefined && data !== '[DONE]') yield data
  } finally {
    reader.releaseLock()
  }
}

function dataOf(event: string): string | undefined {
  const lines = event
    .split(/\r?\n/)
    .filter((l) => l.startsWith('data:'))
    .map((l) => l.slice(5).replace(/^ /, ''))
  return lines.length ? lines.join('\n') : undefined
}
