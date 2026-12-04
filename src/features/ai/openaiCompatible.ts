import {
  AIError,
  abortedError,
  errorFromStatus,
  networkError,
  parseRetryAfter,
  redact,
} from './errors'
import { isLocalUrl, presetById } from './presets'
import { readSse } from './sse'
import type { AIProvider, ChatRequest, ChatResult, Model, PresetId } from './types'

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

/**
 * Adaptador para todo lo compatible con la API de OpenAI (OpenRouter, OpenAI,
 * Gemini, Ollama, LM Studio, personalizado). Usa `fetch` directo desde el
 * navegador: ninguna petición pasa por un servidor de Nebula.
 */
export class OpenAICompatibleProvider implements AIProvider {
  readonly kind = 'openai-compatible' as const
  readonly preset: PresetId
  private readonly baseUrl: string
  private readonly apiKey?: string

  constructor(opts: { preset: PresetId; baseUrl: string; apiKey?: string }) {
    this.preset = opts.preset
    this.baseUrl = opts.baseUrl.replace(/\/+$/, '')
    this.apiKey = opts.apiKey?.trim() || undefined
  }

  private headers(json: boolean): Record<string, string> {
    const h: Record<string, string> = {}
    if (json) h['Content-Type'] = 'application/json'
    if (this.apiKey) h.Authorization = `Bearer ${this.apiKey}`
    // OpenRouter: nombre de la app en sus estadísticas (no lleva contenido).
    if (this.preset === 'openrouter') h['X-Title'] = 'Nebula'
    return h
  }

  private async request(path: string, init: RequestInit, model?: string): Promise<Response> {
    let res: Response
    try {
      res = await fetch(`${this.baseUrl}${path}`, init)
    } catch (e) {
      if (init.signal?.aborted) throw abortedError()
      void e
      throw networkError(this.baseUrl, presetById(this.preset).local || isLocalUrl(this.baseUrl))
    }
    if (!res.ok) {
      const detail = await errorDetail(res, this.apiKey)
      throw errorFromStatus(res.status, detail, {
        retryAfterMs: parseRetryAfter(res.headers.get('retry-after')),
        model,
      })
    }
    return res
  }

  async listModels(signal?: AbortSignal): Promise<Model[]> {
    const res = await this.request('/models', { headers: this.headers(false), signal })
    const body: unknown = await res.json().catch(() => null)
    const data = isObject(body) && Array.isArray(body.data) ? body.data : null
    if (!data)
      throw new AIError('bad-response', 'La respuesta del proveedor no tiene una lista de modelos.')
    return data
      .filter(isObject)
      .filter((m) => typeof m.id === 'string')
      .map((m): Model => {
        const id = m.id as string
        const pricing = isObject(m.pricing) ? m.pricing : null
        const input = pricing ? Number(pricing.prompt) : NaN
        const output = pricing ? Number(pricing.completion) : NaN
        return {
          id,
          name: typeof m.name === 'string' && m.name ? m.name : id,
          contextLength: typeof m.context_length === 'number' ? m.context_length : undefined,
          // OpenRouter da dólares por token; aquí, por millón.
          pricing:
            Number.isFinite(input) && Number.isFinite(output) && input >= 0 && output >= 0
              ? { input: input * 1e6, output: output * 1e6 }
              : undefined,
        }
      })
      .toSorted((a, b) => a.name.localeCompare(b.name))
  }

  private body(req: ChatRequest, stream: boolean) {
    const body: Record<string, unknown> = { model: req.model, messages: req.messages, stream }
    if (req.maxTokens) {
      // Los modelos nuevos de OpenAI solo aceptan max_completion_tokens.
      body[this.preset === 'openai' ? 'max_completion_tokens' : 'max_tokens'] = req.maxTokens
    }
    // Modo JSON solo donde está documentado como compatible (OpenAI y Ollama).
    if (req.json && (this.preset === 'openai' || this.preset === 'ollama'))
      body.response_format = { type: 'json_object' }
    if (stream && this.preset !== 'lmstudio') body.stream_options = { include_usage: true }
    return JSON.stringify(body)
  }

  async complete(req: ChatRequest): Promise<ChatResult> {
    const res = await this.request(
      '/chat/completions',
      {
        method: 'POST',
        headers: this.headers(true),
        body: this.body(req, false),
        signal: req.signal,
      },
      req.model,
    )
    const body: unknown = await res.json().catch(() => null)
    if (!isObject(body)) throw new AIError('bad-response', 'Respuesta del proveedor ilegible.')
    // OpenRouter puede devolver 200 con un error dentro.
    throwIfBodyError(body, this.apiKey)
    const choice = Array.isArray(body.choices) && isObject(body.choices[0]) ? body.choices[0] : null
    const message = choice && isObject(choice.message) ? choice.message : null
    const text = message && typeof message.content === 'string' ? message.content : ''
    const usage = isObject(body.usage) ? body.usage : null
    return {
      text,
      usage: usage
        ? {
            inputTokens: Number(usage.prompt_tokens) || 0,
            outputTokens: Number(usage.completion_tokens) || 0,
          }
        : undefined,
    }
  }

  async *chat(req: ChatRequest): AsyncGenerator<string> {
    const res = await this.request(
      '/chat/completions',
      {
        method: 'POST',
        headers: this.headers(true),
        body: this.body(req, true),
        signal: req.signal,
      },
      req.model,
    )
    if (!res.body) throw new AIError('bad-response', 'El proveedor no ha enviado respuesta.')
    try {
      for await (const data of readSse(res.body)) {
        let chunk: unknown
        try {
          chunk = JSON.parse(data)
        } catch {
          continue
        }
        if (!isObject(chunk)) continue
        throwIfBodyError(chunk, this.apiKey)
        const choice =
          Array.isArray(chunk.choices) && isObject(chunk.choices[0]) ? chunk.choices[0] : null
        const delta = choice && isObject(choice.delta) ? choice.delta : null
        if (delta && typeof delta.content === 'string' && delta.content) yield delta.content
      }
    } catch (e) {
      if (req.signal?.aborted) throw abortedError()
      throw e
    }
  }
}

async function errorDetail(res: Response, key?: string): Promise<string> {
  const text = await res.text().catch(() => '')
  try {
    const body: unknown = JSON.parse(text)
    const err = isObject(body) ? body.error : null
    const msg = isObject(err) ? err.message : typeof err === 'string' ? err : null
    if (typeof msg === 'string') return redact(msg, key)
  } catch {
    // no es JSON
  }
  return redact(text.trim(), key)
}

function throwIfBodyError(body: Record<string, unknown>, key?: string) {
  const err = body.error
  if (!isObject(err)) return
  const code = Number(err.code)
  const msg = typeof err.message === 'string' ? redact(err.message, key) : ''
  throw errorFromStatus(Number.isFinite(code) && code >= 400 ? code : 502, msg)
}
