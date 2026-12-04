import { create } from 'zustand'
import type { AIProvider, Pricing } from '../features/ai/types'
import { EnrichRunner, type RunProgress } from '../features/enrich/runner'
import { useNotesStore } from './notesStore'

/**
 * El lote de enriquecimiento vive aquí y no en el diálogo: se puede cerrar el
 * diálogo y seguir usando la app mientras trabaja (la barra superior enseña
 * el progreso).
 */
type EnrichState = {
  runner: EnrichRunner | null
  progress: RunProgress | null
  /** Precio del modelo del lote, para calcular el coste real. */
  pricing?: Pricing
  free: boolean
  start: (opts: {
    provider: AIProvider
    model: string
    ids: string[]
    concurrency: number
    pricing?: Pricing
    free: boolean
  }) => void
  pause: () => void
  resume: () => void
  cancel: () => void
  reset: () => void
}

export const useEnrichStore = create<EnrichState>()((set, get) => ({
  runner: null,
  progress: null,
  free: false,

  start: ({ provider, model, ids, concurrency, pricing, free }) => {
    if (isRunning(get().progress)) return
    const runner = new EnrichRunner({
      provider,
      model,
      ids,
      concurrency,
      getNotes: () => useNotesStore.getState().notes,
      save: (notes) => useNotesStore.getState().updateNotes(notes),
      onProgress: (progress) => set({ progress }),
    })
    set({ runner, progress: runner.state, pricing, free })
    void runner.run()
  },
  pause: () => get().runner?.pause(),
  resume: () => {
    const { runner, progress } = get()
    if (runner && progress && !isRunning(progress)) void runner.run()
  },
  cancel: () => get().runner?.cancel(),
  reset: () => {
    if (!isRunning(get().progress)) set({ runner: null, progress: null })
  },
}))

export function isRunning(p: RunProgress | null): boolean {
  return !!p && (p.phase === 'summary' || p.phase === 'links' || p.phase === 'idle')
}
