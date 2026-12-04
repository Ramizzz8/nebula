import type Anthropic from '@anthropic-ai/sdk'
import {
  AIError,
  abortedError,
  errorFromStatus,
  networkError,
  parseRetryAfter,
  redact,
} from './errors'
import type { AIProvider, ChatRequest, ChatResult, Model } from './types'

/**
 * Adaptador nativo de Claude con el SDK oficial (`@anthropic-ai/sdk`). Se carga
 * bajo demanda para no engordar la app a quien no use Claude.
 *
 * `dangerouslyAllowBrowser`: el SDK lo exige para llamar desde el navegador y
 * añade la cabecera `anthropic-dangerous-direct-browser-access`. Aquí es justo
 * lo que se quiere: la clave es del propio usuario y nunca pasa por un
 * servidor nuestro (los riesgos se explican en el asistente de conexión).
 */
export class AnthropicProvider implements AIProvider {
  readonly kind = 'anthropic' as const
  readonly preset = 'claude' as const
  private readonly apiKey: string
  private client?: Promise<Anthropic>

  constructor(opts: { apiKey?: string }) {
    this.apiKey = opts.apiKey?.trim() ?? ''
  }

  private sdk(): Promise<Anthropic> {
    this.client ??= import('@anthropic-ai/sdk').then(
      ({ default: Sdk }) =>
        new Sdk({
          apiKey: this.apiKey,
          dangerouslyAllowBrowser: true,
          // Los reintentos los gestiona Nebula (con aviso en la interfaz).
          maxRetries: 0,
        }),
    )
    return this.client
  }

  private async mapError(e: unknown, signal?: AbortSignal, model?: string): Promise<AIError> {
    if (e instanceof AIError) return e
    const { APIUserAbortError, APIConnectionError, APIError } = await import('@anthropic-ai/sdk')
    if (signal?.aborted || e instanceof APIUserAbortError) return abortedError()
    if (e instanceof APIConnectionError) return networkError('https://api.anthropic.com', false)
    if (e instanceof APIError && typeof e.status === 'number') {
      const retryAfter = e.headers?.get?.('retry-after') ?? null
      const detail =
        isObject(e.error) && isObject(e.error.error) ? String(e.error.error.message ?? '') : ''
      return errorFromStatus(e.status, redact(detail, this.apiKey), {
        retryAfterMs: parseRetryAfter(retryAfter),
        model,
      })
    }
    return new AIError(
      'bad-response',
      redact(e instanceof Error ? e.message : String(e), this.apiKey),
    )
  }

  async listModels(signal?: AbortSignal): Promise<Model[]> {
    const client = await this.sdk()
    try {
      const models: Model[] = []
      for await (const m of client.models.list({ limit: 100 }, { signal })) {
        models.push({
          id: m.id,
          name: m.display_name || m.id,
          contextLength: m.max_input_tokens ?? undefined,
        })
      }
      return models
    } catch (e) {
      throw await this.mapError(e, signal)
    }
  }

  private params(req: ChatRequest) {
    const system = req.messages
      .filter((m) => m.role === 'system')
      .map((m) => m.content)
      .join('\n\n')
    return {
      model: req.model,
      max_tokens: req.maxTokens ?? 4096,
      ...(system ? { system } : {}),
      messages: req.messages
        .filter((m) => m.role !== 'system')
        .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content })),
    }
  }

  async complete(req: ChatRequest): Promise<ChatResult> {
    const client = await this.sdk()
    try {
      const msg = await client.messages.create(this.params(req), { signal: req.signal })
      if (msg.stop_reason === 'refusal')
        throw new AIError('forbidden', 'Claude ha rechazado esta petición.')
      const text = msg.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('')
      return {
        text,
        usage: { inputTokens: msg.usage.input_tokens, outputTokens: msg.usage.output_tokens },
      }
    } catch (e) {
      throw await this.mapError(e, req.signal, req.model)
    }
  }

  async *chat(req: ChatRequest): AsyncGenerator<string> {
    const client = await this.sdk()
    try {
      const stream = client.messages.stream(this.params(req), { signal: req.signal })
      for await (const event of stream) {
        if (event.type === 'content_block_delta' && event.delta.type === 'text_delta')
          yield event.delta.text
      }
    } catch (e) {
      throw await this.mapError(e, req.signal, req.model)
    }
  }
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
