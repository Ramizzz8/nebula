import type { PresetId, ProviderKind } from './types'

/**
 * Un preset es solo configuración: añadir un proveedor compatible con OpenAI
 * nuevo = añadir una entrada aquí. Datos comprobados en la documentación
 * oficial de cada proveedor (2026-12-04); ver docs/proveedores-ia.md.
 */
export type Preset = {
  id: PresetId
  kind: ProviderKind
  name: string
  description: string
  baseUrl: string
  /** La URL se puede cambiar (modelos locales y personalizado). */
  editableUrl: boolean
  needsKey: 'yes' | 'no' | 'optional'
  keyUrl?: string
  local: boolean
  /** Publica precios por modelo (permite estimar el coste). */
  publishesPrices: boolean
  /** Aviso que se muestra en el asistente (compatibilidad, CORS…). */
  note?: string
}

export const PRESETS: Preset[] = [
  {
    id: 'openrouter',
    kind: 'openai-compatible',
    name: 'OpenRouter',
    description:
      'Recomendado si no sabes cuál elegir: cientos de modelos, algunos gratis, con precios publicados.',
    baseUrl: 'https://openrouter.ai/api/v1',
    editableUrl: false,
    needsKey: 'yes',
    keyUrl: 'https://openrouter.ai/settings/keys',
    local: false,
    publishesPrices: true,
  },
  {
    id: 'ollama',
    kind: 'openai-compatible',
    name: 'Ollama (local)',
    description: '100 % privado y gratis: el modelo corre en tu ordenador y nada sale de él.',
    baseUrl: 'http://localhost:11434/v1',
    editableUrl: true,
    needsKey: 'no',
    local: true,
    publishesPrices: false,
    note: 'Si Nebula no está en localhost, añade su dirección a la variable OLLAMA_ORIGINS y reinicia Ollama.',
  },
  {
    id: 'lmstudio',
    kind: 'openai-compatible',
    name: 'LM Studio (local)',
    description: 'Igual que Ollama: modelos en tu ordenador, privado y gratis.',
    baseUrl: 'http://localhost:1234/v1',
    editableUrl: true,
    needsKey: 'no',
    local: true,
    publishesPrices: false,
    note: 'Arranca el servidor en la pestaña Developer y activa «Enable CORS» en sus ajustes.',
  },
  {
    id: 'claude',
    kind: 'anthropic',
    name: 'Claude (Anthropic)',
    description: 'API oficial de Anthropic, con su propio formato.',
    baseUrl: 'https://api.anthropic.com',
    editableUrl: false,
    needsKey: 'yes',
    keyUrl: 'https://platform.claude.com/settings/keys',
    local: false,
    publishesPrices: false,
    note: 'La API no publica precios por modelo: Nebula no puede estimar el coste en dólares, solo los tokens.',
  },
  {
    id: 'openai',
    kind: 'openai-compatible',
    name: 'OpenAI',
    description: 'Modelos GPT con tu clave de OpenAI.',
    baseUrl: 'https://api.openai.com/v1',
    editableUrl: false,
    needsKey: 'yes',
    keyUrl: 'https://platform.openai.com/api-keys',
    local: false,
    publishesPrices: false,
    note: 'La API no publica precios por modelo: solo se estiman los tokens.',
  },
  {
    id: 'gemini',
    kind: 'openai-compatible',
    name: 'Google Gemini',
    description: 'Gemini a través de su endpoint compatible con OpenAI.',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    editableUrl: false,
    needsKey: 'yes',
    keyUrl: 'https://aistudio.google.com/apikey',
    local: false,
    publishesPrices: false,
    note: 'Google no documenta el uso desde el navegador (CORS): si falla, usa Gemini a través de OpenRouter.',
  },
  {
    id: 'custom',
    kind: 'openai-compatible',
    name: 'Personalizado',
    description:
      'Cualquier servicio compatible con la API de OpenAI (Groq, Mistral, DeepSeek, un servidor propio…).',
    baseUrl: '',
    editableUrl: true,
    needsKey: 'optional',
    local: false,
    publishesPrices: false,
    note: 'El servicio tiene que permitir peticiones desde el navegador (CORS).',
  },
]

export function presetById(id: PresetId): Preset {
  return PRESETS.find((p) => p.id === id) ?? PRESETS[0]
}

/** ¿La URL apunta a este ordenador? (para avisos de CORS y para "gratis"). */
export function isLocalUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '[::1]' ||
      host.endsWith('.localhost')
    )
  } catch {
    return false
  }
}
