import { stableHash } from '../../lib/hash'
import type { Note } from '../../types/note'
import { AIError, isAbort } from '../ai/errors'
import type { AIProvider, Usage } from '../ai/types'
import { CandidateFinder } from './candidates'
import {
  groundTags,
  linksMessages,
  parseLinks,
  parseSummaryTags,
  sharesTopic,
  summaryTagsMessages,
  tagVocabulary,
} from './prompts'

/**
 * Proceso por lotes del enriquecimiento: primero resumen y etiquetas de cada
 * nota, después enlaces sugeridos (necesitan los resúmenes de las demás).
 *
 * - Cada nota se guarda al terminarla: si se pausa, se cierra la pestaña o
 *   falla algo, al reanudar se sigue por donde iba.
 * - Reintentos con espera creciente (o la que pida el proveedor) ante límites
 *   de peticiones y caídas temporales; ante un 429 baja a una petición a la vez.
 * - Errores que no se arreglan esperando (clave, saldo, modelo) paran el lote.
 */

export const contentHash = (note: Note) => stableHash(note.content)

export const needsSummary = (n: Note) =>
  !n.enrichment || n.enrichment.contentHash !== contentHash(n)
export const needsLinks = (n: Note) => !!n.enrichment && !n.enrichment.linksAt

/**
 * Etiquetas que puso la IA en un enriquecimiento anterior. Las notas
 * enriquecidas antes de guardar esto: en los chats importados todas las
 * etiquetas son de la IA (las exportaciones no traen etiquetas); en las demás
 * no se puede saber y se conservan.
 */
export function aiTags(n: Note): string[] {
  if (!n.enrichment) return []
  if (n.enrichment.tags) return n.enrichment.tags
  return n.source === 'claude' || n.source === 'chatgpt' ? n.tags : []
}

export type RunPhase = 'idle' | 'summary' | 'links' | 'paused' | 'done' | 'cancelled' | 'error'

export type RunProgress = {
  phase: RunPhase
  /** Pasos hechos y totales (cada nota cuenta dos: resumen y enlaces). */
  done: number
  total: number
  failed: number
  usage: Usage
  /** Esperando antes de reintentar (ms), si es el caso. */
  waitingMs?: number
  message?: string
  /** Sugerencias de enlaces nuevas en este lote. */
  suggested: number
}

export type RunnerOptions = {
  provider: AIProvider
  model: string
  /** Notas elegidas (ids), en el orden en que se procesan. */
  ids: string[]
  concurrency: number
  getNotes: () => Record<string, Note>
  save: (notes: Note[]) => Promise<void>
  onProgress: (p: RunProgress) => void
  /** Para tests: espera sin temporizadores reales. */
  sleep?: (ms: number, signal: AbortSignal) => Promise<void>
  maxAttempts?: number
}

const defaultSleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms)
    signal.addEventListener('abort', () => {
      clearTimeout(t)
      reject(new DOMException('Aborted', 'AbortError'))
    })
  })

export class EnrichRunner {
  private opts: RunnerOptions
  private controller = new AbortController()
  private pauseRequested = false
  private limit: number
  private progress: RunProgress

  constructor(opts: RunnerOptions) {
    this.opts = opts
    this.limit = Math.max(1, opts.concurrency)
    this.progress = {
      phase: 'idle',
      done: 0,
      total: opts.ids.length * 2,
      failed: 0,
      usage: { inputTokens: 0, outputTokens: 0 },
      suggested: 0,
    }
  }

  get state() {
    return this.progress
  }

  private emit(patch: Partial<RunProgress>) {
    this.progress = { ...this.progress, ...patch }
    this.opts.onProgress(this.progress)
  }

  /** Termina la petición en curso y se detiene. Se puede reanudar con `run`. */
  pause() {
    this.pauseRequested = true
  }

  cancel() {
    this.controller.abort()
  }

  private get stopped() {
    return this.pauseRequested || this.controller.signal.aborted
  }

  async run(): Promise<RunProgress> {
    if (this.controller.signal.aborted) this.controller = new AbortController()
    this.pauseRequested = false
    const notes = () => this.opts.getNotes()
    const selected = () => this.opts.ids.map((id) => notes()[id]).filter(Boolean)
    // Lo ya hecho (de este lote o de uno anterior) cuenta como hecho.
    const already = selected().reduce(
      (s, n) => s + (needsSummary(n) ? 0 : 1) + (needsLinks(n) || needsSummary(n) ? 0 : 1),
      0,
    )
    this.emit({ phase: 'summary', done: Math.max(this.progress.done, already), message: undefined })

    try {
      const summaryQueue = selected()
        .filter(needsSummary)
        .map((n) => n.id)
      await this.pool(summaryQueue, (id) => this.summarize(id))
      if (this.stopped) return this.finishStopped()

      this.emit({ phase: 'links' })
      const finder = new CandidateFinder(Object.values(notes()).filter((n) => n.summary))
      const linksQueue = selected()
        .filter(needsLinks)
        .map((n) => n.id)
      await this.pool(linksQueue, (id) => this.suggestLinks(id, finder))
      if (this.stopped) return this.finishStopped()

      this.emit({ phase: 'done', waitingMs: undefined })
    } catch (e) {
      if (isAbort(e)) return this.finishStopped()
      this.emit({
        phase: 'error',
        waitingMs: undefined,
        message: e instanceof AIError ? e.message : 'Error inesperado durante el enriquecimiento.',
      })
    }
    return this.progress
  }

  private finishStopped() {
    this.emit({
      phase: this.controller.signal.aborted ? 'cancelled' : 'paused',
      waitingMs: undefined,
    })
    return this.progress
  }

  /** Reparte la cola entre `limit` trabajadores; el límite puede bajar en marcha. */
  private async pool(queue: string[], work: (id: string) => Promise<void>) {
    const items = [...queue]
    const worker = async (index: number) => {
      while (items.length && !this.stopped && index < this.limit) {
        const id = items.shift()!
        await work(id)
      }
    }
    await Promise.all(Array.from({ length: this.limit }, (_, i) => worker(i)))
    // Si el límite bajó, puede quedar algo: lo termina un solo trabajador.
    while (items.length && !this.stopped) await work(items.shift()!)
  }

  private async call(
    messages: Parameters<AIProvider['complete']>[0]['messages'],
    maxTokens: number,
  ) {
    const sleep = this.opts.sleep ?? defaultSleep
    const attempts = this.opts.maxAttempts ?? 6
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await this.opts.provider.complete({
          model: this.opts.model,
          messages,
          maxTokens,
          json: true,
          signal: this.controller.signal,
        })
        if (this.progress.waitingMs) this.emit({ waitingMs: undefined })
        if (res.usage)
          this.emit({
            usage: {
              inputTokens: this.progress.usage.inputTokens + res.usage.inputTokens,
              outputTokens: this.progress.usage.outputTokens + res.usage.outputTokens,
            },
          })
        return res.text
      } catch (e) {
        if (!(e instanceof AIError) || !e.retryable || attempt + 1 >= attempts) throw e
        if (e.kind === 'rate-limit') this.limit = 1
        const backoff = Math.min(60_000, 2000 * 2 ** attempt) + Math.round(Math.random() * 500)
        const wait = e.retryAfterMs ?? backoff
        this.emit({ waitingMs: wait, message: e.message })
        await sleep(wait, this.controller.signal)
        this.emit({ waitingMs: undefined, message: undefined })
      }
    }
  }

  private async summarize(id: string) {
    const note = this.opts.getNotes()[id]
    if (!note || !needsSummary(note)) return
    const vocabulary = tagVocabulary(Object.values(this.opts.getNotes()))
    const text = await this.call(summaryTagsMessages(note, vocabulary), 1024)
    const parsed = parseSummaryTags(text)
    const fresh = this.opts.getNotes()[id] ?? note
    if (!parsed) {
      // Respuesta inservible: se marca como fallida y se sigue con las demás.
      this.emit({ failed: this.progress.failed + 1, done: this.progress.done + 2 })
      return
    }
    const tags = groundTags(parsed.tags, vocabulary, fresh, parsed.summary)
    const previous = new Set(aiTags(fresh))
    await this.opts.save([
      {
        ...fresh,
        summary: parsed.summary,
        tags: [...new Set([...fresh.tags.filter((t) => !previous.has(t)), ...tags])],
        enrichment: {
          model: this.opts.model,
          at: new Date().toISOString(),
          contentHash: contentHash(fresh),
          tags,
        },
      },
    ])
    this.emit({ done: this.progress.done + 1 })
  }

  private async suggestLinks(id: string, finder: CandidateFinder) {
    const note = this.opts.getNotes()[id]
    if (!note || !needsLinks(note)) return
    const pending = new Set(note.suggestedLinks ?? [])
    const candidates = finder.find(note).filter((c) => !pending.has(c.id))
    let chosen: string[] = []
    if (candidates.length) {
      const text = await this.call(linksMessages(note, candidates), 512)
      chosen = parseLinks(text, candidates.length)
        .map((i) => candidates[i])
        .filter((c) => sharesTopic(note, c))
        .map((c) => c.id)
    }
    const fresh = this.opts.getNotes()[id] ?? note
    const suggested = [...new Set([...(fresh.suggestedLinks ?? []), ...chosen])].filter(
      (x) => !fresh.links.includes(x) && !(fresh.rejectedLinks ?? []).includes(x),
    )
    await this.opts.save([
      {
        ...fresh,
        suggestedLinks: suggested.length ? suggested : undefined,
        enrichment: fresh.enrichment && { ...fresh.enrichment, linksAt: new Date().toISOString() },
      },
    ])
    this.emit({ done: this.progress.done + 1, suggested: this.progress.suggested + chosen.length })
  }
}
