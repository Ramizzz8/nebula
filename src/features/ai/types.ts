/**
 * Capa de proveedores de IA (sección 5 del plan). El resto de la app solo ve
 * `AIProvider`: nunca sabe si detrás hay OpenRouter, Ollama o Claude.
 */

export type ProviderKind = 'openai-compatible' | 'anthropic'

export type PresetId =
  'openrouter' | 'openai' | 'gemini' | 'ollama' | 'lmstudio' | 'custom' | 'claude'

/** Precio en dólares por millón de tokens. */
export type Pricing = { input: number; output: number }

export type Model = {
  id: string
  name: string
  contextLength?: number
  /** Solo si el proveedor publica precios (OpenRouter). */
  pricing?: Pricing
}

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string }

export type ChatRequest = {
  model: string
  messages: ChatMessage[]
  maxTokens?: number
  /** Pide una respuesta en JSON cuando el proveedor lo permite. */
  json?: boolean
  signal?: AbortSignal
}

export type Usage = { inputTokens: number; outputTokens: number }

export type ChatResult = { text: string; usage?: Usage }

export interface AIProvider {
  kind: ProviderKind
  preset: PresetId
  listModels(signal?: AbortSignal): Promise<Model[]>
  /** Respuesta por trozos (streaming). */
  chat(req: ChatRequest): AsyncIterable<string>
  /** Respuesta completa, con el uso de tokens si el proveedor lo da. */
  complete(req: ChatRequest): Promise<ChatResult>
}

/** Una conexión guardada por el usuario. La clave nunca sale de su navegador. */
export type Connection = {
  id: string
  name: string
  preset: PresetId
  baseUrl: string
  /** Clave en claro (si no está cifrada). */
  apiKey?: string
  /** Clave cifrada con la contraseña del usuario. */
  encryptedKey?: EncryptedSecret
  /** Modelo elegido para cada tarea. */
  models: { enrich?: string; chat?: string }
}

export type EncryptedSecret = { salt: string; iv: string; data: string }
