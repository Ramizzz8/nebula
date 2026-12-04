import { AnthropicProvider } from './anthropic'
import { OpenAICompatibleProvider } from './openaiCompatible'
import { presetById } from './presets'
import type { AIProvider, PresetId } from './types'

/** Crea el proveedor de una conexión (con la clave ya descifrada). */
export function createProvider(opts: {
  preset: PresetId
  baseUrl: string
  apiKey?: string
}): AIProvider {
  return presetById(opts.preset).kind === 'anthropic'
    ? new AnthropicProvider({ apiKey: opts.apiKey })
    : new OpenAICompatibleProvider(opts)
}

/**
 * "Probar conexión": lista los modelos (comprueba URL, clave y CORS). Si se
 * indica un modelo, además le pide una respuesta mínima.
 */
export async function testConnection(
  provider: AIProvider,
  model?: string,
  signal?: AbortSignal,
): Promise<{ models: Awaited<ReturnType<AIProvider['listModels']>>; reply?: string }> {
  const models = await provider.listModels(signal)
  if (!model) return { models }
  const { text } = await provider.complete({
    model,
    messages: [{ role: 'user', content: 'Responde solo con la palabra: OK' }],
    maxTokens: 64,
    signal,
  })
  return { models, reply: text.trim().slice(0, 40) }
}
