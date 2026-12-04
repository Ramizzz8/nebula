import { create } from 'zustand'
import { decryptSecret, encryptSecret } from '../features/ai/crypto'
import { presetById } from '../features/ai/presets'
import { createProvider } from '../features/ai/provider'
import type { AIProvider, Connection, Model } from '../features/ai/types'
import { getSetting, setSetting } from '../lib/db'

const CONNECTIONS_KEY = 'ai:connections'
const ACTIVE_KEY = 'ai:active'

/**
 * Conexiones de IA del usuario. Se guardan en IndexedDB (solo en su
 * navegador). Las claves cifradas se descifran en memoria al desbloquear y se
 * olvidan al recargar.
 */
type AiState = {
  connections: Connection[]
  activeId: string | null
  loaded: boolean
  /** Claves descifradas en esta sesión (nunca se guardan así). */
  unlocked: Record<string, string>
  /** Modelos obtenidos del proveedor (para precios y selectores). */
  models: Record<string, Model[]>
  load: () => Promise<void>
  /** Crea o actualiza. Con `password`, la clave se guarda cifrada. */
  saveConnection: (
    conn: Connection,
    secret: { apiKey?: string; password?: string },
  ) => Promise<void>
  removeConnection: (id: string) => Promise<void>
  setActive: (id: string) => Promise<void>
  unlock: (id: string, password: string) => Promise<void>
  /** Borra todas las claves (las conexiones quedan, sin clave). */
  clearKeys: () => Promise<void>
  setModels: (id: string, models: Model[]) => void
}

async function persist(connections: Connection[], activeId: string | null) {
  await setSetting(CONNECTIONS_KEY, connections)
  await setSetting(ACTIVE_KEY, activeId)
}

export const useAiStore = create<AiState>()((set, get) => ({
  connections: [],
  activeId: null,
  loaded: false,
  unlocked: {},
  models: {},

  load: async () => {
    const connections = (await getSetting<Connection[]>(CONNECTIONS_KEY)) ?? []
    const activeId = (await getSetting<string | null>(ACTIVE_KEY)) ?? connections[0]?.id ?? null
    set({ connections, activeId, loaded: true })
  },

  saveConnection: async (conn, { apiKey, password }) => {
    const next: Connection = { ...conn, apiKey: undefined, encryptedKey: undefined }
    const unlocked = { ...get().unlocked }
    const prev = get().connections.find((c) => c.id === conn.id)
    if (apiKey) {
      if (password) next.encryptedKey = await encryptSecret(apiKey, password)
      else next.apiKey = apiKey
      unlocked[conn.id] = apiKey
    } else if (prev) {
      // Sin clave nueva: se conserva la que hubiera.
      next.apiKey = prev.apiKey
      next.encryptedKey = prev.encryptedKey
    }
    const connections = prev
      ? get().connections.map((c) => (c.id === conn.id ? next : c))
      : [...get().connections, next]
    const activeId = get().activeId ?? conn.id
    await persist(connections, activeId)
    set({ connections, activeId, unlocked })
  },

  removeConnection: async (id) => {
    const connections = get().connections.filter((c) => c.id !== id)
    const activeId = get().activeId === id ? (connections[0]?.id ?? null) : get().activeId
    const { [id]: _removed, ...unlocked } = get().unlocked
    void _removed
    await persist(connections, activeId)
    set({ connections, activeId, unlocked })
  },

  setActive: async (id) => {
    await setSetting(ACTIVE_KEY, id)
    set({ activeId: id })
  },

  unlock: async (id, password) => {
    const conn = get().connections.find((c) => c.id === id)
    if (!conn?.encryptedKey) return
    const key = await decryptSecret(conn.encryptedKey, password)
    set({ unlocked: { ...get().unlocked, [id]: key } })
  },

  clearKeys: async () => {
    const connections = get().connections.map((c) => ({
      ...c,
      apiKey: undefined,
      encryptedKey: undefined,
    }))
    await persist(connections, get().activeId)
    set({ connections, unlocked: {} })
  },

  setModels: (id, models) => set({ models: { ...get().models, [id]: models } }),
}))

/** ¿Hace falta pedir la contraseña antes de usar esta conexión? */
export function isLocked(conn: Connection, unlocked: Record<string, string>): boolean {
  return !!conn.encryptedKey && !(conn.id in unlocked)
}

/** ¿Le falta la clave a una conexión que la necesita? */
export function missingKey(conn: Connection): boolean {
  return presetById(conn.preset).needsKey === 'yes' && !conn.apiKey && !conn.encryptedKey
}

/** Proveedor listo para usar, o null si está bloqueada. */
export function providerFor(conn: Connection, unlocked: Record<string, string>): AIProvider | null {
  if (isLocked(conn, unlocked)) return null
  return createProvider({
    preset: conn.preset,
    baseUrl: conn.baseUrl,
    apiKey: unlocked[conn.id] ?? conn.apiKey,
  })
}

export function useActiveConnection(): Connection | null {
  return useAiStore((s) => s.connections.find((c) => c.id === s.activeId) ?? null)
}
