import { afterEach, describe, expect, it, vi } from 'vitest'
import { AIError, redact } from './errors'
import { OpenAICompatibleProvider } from './openaiCompatible'

const KEY = 'sk-or-v1-abcdefghijklmnopqrstuvwxyz'

function mockFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const fn = vi.fn<typeof handler>(handler)
  vi.stubGlobal('fetch', fn)
  return fn
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })

function sse(events: string[]): Response {
  const enc = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      // Trozos cortados a mitad de evento, como llegan por la red.
      const text = events.map((e) => `${e}\n\n`).join('')
      for (let i = 0; i < text.length; i += 7) c.enqueue(enc.encode(text.slice(i, i + 7)))
      c.close()
    },
  })
  return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } })
}

afterEach(() => vi.unstubAllGlobals())

async function drain(stream: AsyncIterable<string>) {
  for await (const _ of stream) void _
}

const openrouter = () =>
  new OpenAICompatibleProvider({
    preset: 'openrouter',
    baseUrl: 'https://openrouter.ai/api/v1/',
    apiKey: KEY,
  })

describe('OpenAICompatibleProvider', () => {
  it('lista modelos con precios por millón de tokens y envía la clave solo en la cabecera', async () => {
    const fetch = mockFetch(() =>
      json({
        data: [
          {
            id: 'b/modelo',
            name: 'Modelo B',
            context_length: 8192,
            pricing: { prompt: '0.000001', completion: '0.000002' },
          },
          { id: 'a/gratis', name: 'Gratis A', pricing: { prompt: '0', completion: '0' } },
          { nada: true },
        ],
      }),
    )
    const models = await openrouter().listModels()
    expect(models.map((m) => m.id)).toEqual(['a/gratis', 'b/modelo'])
    expect(models[1].pricing).toEqual({ input: 1, output: 2 })
    expect(models[1].contextLength).toBe(8192)
    const [url, init] = fetch.mock.calls[0]
    expect(url).toBe('https://openrouter.ai/api/v1/models')
    expect(url).not.toContain(KEY)
    expect((init!.headers as Record<string, string>).Authorization).toBe(`Bearer ${KEY}`)
  })

  it('sin clave (Ollama) no manda Authorization y pide modo JSON', async () => {
    const fetch = mockFetch(() => json({ choices: [{ message: { content: '{"a":1}' } }] }))
    const p = new OpenAICompatibleProvider({
      preset: 'ollama',
      baseUrl: 'http://localhost:11434/v1',
    })
    const res = await p.complete({
      model: 'llama',
      messages: [{ role: 'user', content: 'hola' }],
      json: true,
      maxTokens: 10,
    })
    expect(res.text).toBe('{"a":1}')
    const init = fetch.mock.calls[0][1]!
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined()
    const body = JSON.parse(init.body as string)
    expect(body).toMatchObject({
      model: 'llama',
      stream: false,
      max_tokens: 10,
      response_format: { type: 'json_object' },
    })
  })

  it('devuelve el uso de tokens', async () => {
    mockFetch(() =>
      json({
        choices: [{ message: { content: 'ok' } }],
        usage: { prompt_tokens: 12, completion_tokens: 3 },
      }),
    )
    const res = await openrouter().complete({ model: 'x', messages: [] })
    expect(res.usage).toEqual({ inputTokens: 12, outputTokens: 3 })
  })

  it('lee la respuesta por streaming (SSE) e ignora comentarios', async () => {
    mockFetch(() =>
      sse([
        ': OPENROUTER PROCESSING',
        'data: {"choices":[{"delta":{"content":"Hola"}}]}',
        'data: {"choices":[{"delta":{"content":", mundo"}}]}',
        'data: {"choices":[{"delta":{}}],"usage":{"prompt_tokens":1}}',
        'data: [DONE]',
      ]),
    )
    const parts: string[] = []
    for await (const t of openrouter().chat({ model: 'x', messages: [] })) parts.push(t)
    expect(parts.join('')).toBe('Hola, mundo')
  })

  it('convierte un error a mitad del streaming en AIError', async () => {
    mockFetch(() =>
      sse([
        'data: {"choices":[{"delta":{"content":"Ho"}}]}',
        'data: {"error":{"code":502,"message":"provider down"},"choices":[{"finish_reason":"error"}]}',
      ]),
    )
    await expect(drain(openrouter().chat({ model: 'x', messages: [] }))).rejects.toMatchObject({
      kind: 'server',
    })
  })

  it.each([
    [401, 'auth'],
    [402, 'credits'],
    [404, 'model'],
    [429, 'rate-limit'],
    [503, 'server'],
  ])('error HTTP %i → %s', async (status, kind) => {
    mockFetch(() =>
      json({ error: { code: status, message: `fallo con ${KEY}` } }, status, {
        'Retry-After': '3',
      }),
    )
    const err = await openrouter()
      .complete({ model: 'x', messages: [] })
      .catch((e: unknown) => e)
    expect(err).toBeInstanceOf(AIError)
    expect((err as AIError).kind).toBe(kind)
    expect((err as AIError).message).not.toContain(KEY)
    expect((err as AIError).retryAfterMs).toBe(3000)
  })

  it('error 200 con el error dentro del cuerpo (OpenRouter)', async () => {
    mockFetch(() => json({ error: { code: 402, message: 'Insufficient credits' } }))
    await expect(openrouter().complete({ model: 'x', messages: [] })).rejects.toMatchObject({
      kind: 'credits',
    })
  })

  it('fallo de red en local: explica CORS y que el programa esté abierto', async () => {
    mockFetch(() => Promise.reject(new TypeError('Failed to fetch')))
    const p = new OpenAICompatibleProvider({
      preset: 'ollama',
      baseUrl: 'http://localhost:11434/v1',
    })
    const err = (await p.listModels().catch((e: unknown) => e)) as AIError
    expect(err.kind).toBe('network')
    expect(err.message).toMatch(/CORS/)
    expect(err.retryable).toBe(true)
  })

  it('cancelar con AbortSignal da un error "aborted"', async () => {
    mockFetch((_, init) => {
      if (init?.signal?.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'))
      return json({})
    })
    const ctrl = new AbortController()
    ctrl.abort()
    await expect(openrouter().listModels(ctrl.signal)).rejects.toMatchObject({ kind: 'aborted' })
  })
})

describe('redact', () => {
  it('quita la clave y cosas con pinta de clave', () => {
    expect(
      redact(`clave ${KEY} y sk-otra12345678 y AIzaSyA1234567890123456789012`, KEY),
    ).not.toMatch(/sk-|AIza/)
  })
})
