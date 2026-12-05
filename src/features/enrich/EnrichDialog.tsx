import { useEffect, useMemo, useState } from 'react'
import { Dialog } from '../../components/Dialog'
import { Button, Field, Notice, inputClass } from '../../components/ui'
import { plural } from '../../lib/plural'
import { isLocked, providerFor, useActiveConnection, useAiStore } from '../../stores/aiStore'
import { isRunning, useEnrichStore } from '../../stores/enrichStore'
import { useNotesStore } from '../../stores/notesStore'
import { useUiStore } from '../../stores/uiStore'
import { formatTokens, formatUsd, isFree } from '../ai/format'
import { isLocalUrl, presetById } from '../ai/presets'
import { costOf, estimateEnrichment } from './estimate'
import { tagVocabulary } from './prompts'
import { needsLinks, needsSummary, type RunProgress } from './runner'

/**
 * Enriquecer notas con IA: resumen, etiquetas y enlaces sugeridos. Antes de
 * empezar enseña cuántas notas, cuántos tokens y (si se puede) cuánto costará,
 * y pide confirmación. El proceso sigue aunque se cierre el diálogo.
 */
export function EnrichDialog() {
  const close = useUiStore((s) => s.closeEnrich)
  const openAi = useUiStore((s) => s.openAi)
  const progress = useEnrichStore((s) => s.progress)

  return (
    <Dialog title="Enriquecer notas con IA" onClose={close}>
      <div className="space-y-5 overflow-y-auto p-5 text-sm text-star-300">
        {progress ? (
          <RunView progress={progress} />
        ) : (
          <Setup
            onConnect={() => {
              close()
              openAi()
            }}
          />
        )}
      </div>
    </Dialog>
  )
}

/** Qué notas entran en el lote. */
type Mode = 'pending' | 'redo' | 'all'

function modeOptions(pending: number, enriched: number) {
  const options: { mode: Mode; label: string; hint: string }[] = [
    { mode: 'pending', label: `Pendientes (${pending})`, hint: 'Las que aún no tienen resumen.' },
    {
      mode: 'redo',
      label: `Rehacer las ya enriquecidas (${enriched})`,
      hint: 'Resumen, etiquetas de la IA y enlaces sugeridos nuevos. Tus etiquetas y los enlaces que ya aceptaste se conservan.',
    },
    {
      mode: 'all',
      label: `Todas (${pending + enriched})`,
      hint: 'Primero las pendientes y después rehace las demás.',
    },
  ]
  return pending > 0 ? options : options.filter((o) => o.mode === 'redo')
}

function Setup({ onConnect }: { onConnect: () => void }) {
  const conn = useActiveConnection()
  const unlocked = useAiStore((s) => s.unlocked)
  const modelList = useAiStore((s) => (conn ? s.models[conn.id] : undefined))
  const notes = useNotesStore((s) => s.notes)
  const start = useEnrichStore((s) => s.start)
  const markForRedo = useNotesStore((s) => s.markForRedo)
  const [limit, setLimit] = useState<number | ''>('')
  const [mode, setMode] = useState<Mode>('pending')
  const [pricesFailed, setPricesFailed] = useState(false)

  // La lista de modelos (con precios) solo vive en memoria: tras recargar, se
  // vuelve a pedir para poder estimar el coste.
  const needsPrices =
    !!conn && !!conn.models.enrich && !modelList && presetById(conn.preset).publishesPrices
  const canAsk = !!conn && !isLocked(conn, unlocked)
  useEffect(() => {
    if (!needsPrices || !canAsk || !conn) return
    const provider = providerFor(conn, unlocked)
    if (!provider) return
    const ctrl = new AbortController()
    provider
      .listModels(ctrl.signal)
      .then((models) => useAiStore.getState().setModels(conn.id, models))
      .catch(() => {
        if (!ctrl.signal.aborted) setPricesFailed(true)
      })
    return () => ctrl.abort()
  }, [needsPrices, canAsk, conn, unlocked])

  const all = useMemo(
    () => Object.values(notes).toSorted((a, b) => b.created.localeCompare(a.created)),
    [notes],
  )
  const pending = useMemo(() => all.filter((n) => needsSummary(n) || needsLinks(n)), [all])
  // Rehacer: las ya enriquecidas otra vez (p. ej. con un modelo mejor o tras
  // cambiar las instrucciones). En «todas», primero las pendientes.
  const enriched = useMemo(() => {
    const p = new Set(pending)
    return all.filter((n) => !p.has(n))
  }, [all, pending])
  const pool = mode === 'pending' ? pending : mode === 'redo' ? enriched : [...pending, ...enriched]
  const chosen = typeof limit === 'number' && limit > 0 ? pool.slice(0, limit) : pool
  const redo = mode !== 'pending'
  const vocabulary = useMemo(() => tagVocabulary(all), [all])

  if (!conn)
    return (
      <>
        <p>
          Para resumir y etiquetar tus notas hace falta conectar una IA (la tuya: en la nube o un
          modelo local).
        </p>
        <Button variant="primary" onClick={onConnect}>
          Conectar una IA
        </Button>
      </>
    )

  const model = conn.models.enrich
  const preset = presetById(conn.preset)
  const free = preset.local || isLocalUrl(conn.baseUrl)
  const pricing = modelList?.find((m) => m.id === model)?.pricing
  const estimate = estimateEnrichment(
    {
      // Las que se rehacen se resumen de nuevo, como las pendientes de resumen.
      summary: chosen.filter((n) => needsSummary(n) || (redo && !needsLinks(n))),
      links: chosen.filter((n) => !needsSummary(n) && needsLinks(n)),
    },
    vocabulary,
    pricing,
    free || isFree(pricing),
    all.length,
  )
  const locked = isLocked(conn, unlocked)

  if (!model)
    return (
      <>
        <p>
          La conexión «{conn.name}» no tiene elegido un modelo para resúmenes. Elígelo en sus
          ajustes (después de «Probar conexión»).
        </p>
        <Button variant="primary" onClick={onConnect}>
          Abrir conexiones
        </Button>
      </>
    )

  return (
    <>
      <p>
        Para cada nota, la IA escribe un <strong className="text-star-100">resumen</strong> de 2-3
        líneas, le pone <strong className="text-star-100">etiquetas</strong> (reutilizando las que
        ya tienes) y propone <strong className="text-star-100">enlaces</strong> a otras notas
        relacionadas. Los enlaces no se escriben hasta que los aceptes.
      </p>
      <p>
        Se usará <strong className="text-star-100">{model}</strong> de «{conn.name}».{' '}
        {free
          ? 'Es un modelo local: nada sale de tu ordenador.'
          : 'El contenido de las notas se envía a ese proveedor.'}
      </p>

      {pending.length === 0 && !redo && (
        <Notice tone="ok">
          Todas tus notas están enriquecidas. Las nuevas o modificadas aparecerán aquí.
        </Notice>
      )}

      {enriched.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="mb-1 font-medium text-star-100">Qué notas</legend>
          {modeOptions(pending.length, enriched.length).map((o) => (
            <label key={o.mode} className="flex items-start gap-2">
              <input
                type="radio"
                name="enrich-mode"
                value={o.mode}
                checked={mode === o.mode}
                onChange={() => {
                  setMode(o.mode)
                  setLimit('')
                }}
                className="mt-1 accent-nebula-500"
              />
              <span className="text-xs text-star-500">
                <strong className="block text-sm font-normal text-star-100">{o.label}</strong>
                {o.hint}
              </span>
            </label>
          ))}
        </fieldset>
      )}

      {pool.length > 0 && (
        <>
          <Field
            label="Máximo de notas"
            hint={`Hay ${plural(pool.length, 'nota', 'notas')} (se empieza por ${mode === 'all' && pending.length ? 'las pendientes y luego ' : ''}las más recientes). Déjalo vacío para hacerlas todas.`}
          >
            <input
              type="number"
              min={1}
              max={pool.length}
              value={limit}
              onChange={(e) => setLimit(e.target.value ? Math.max(1, Number(e.target.value)) : '')}
              placeholder={String(pool.length)}
              className={`${inputClass} max-w-40`}
            />
          </Field>

          <section
            aria-label="Estimación"
            className="space-y-1 rounded-lg border border-space-700 p-4"
          >
            <h3 className="font-medium text-star-50">Estimación</h3>
            <p>
              {plural(estimate.notes, 'nota', 'notas')} · ~{formatTokens(estimate.inputTokens)}{' '}
              tokens de entrada y ~{formatTokens(estimate.outputTokens)} de salida.
            </p>
            <p className="text-base text-star-50">
              {estimate.cost === 0
                ? 'Gratis'
                : estimate.cost !== null
                  ? `Coste aproximado: ${formatUsd(estimate.cost)}`
                  : needsPrices && !pricesFailed && canAsk
                    ? 'Consultando precios…'
                    : needsPrices
                      ? 'Coste: no se han podido consultar los precios del modelo.'
                      : 'Coste: no se puede estimar (este proveedor no publica precios por modelo).'}
            </p>
            <p className="text-xs text-star-500">
              Es una aproximación. Los modelos que «razonan» gastan además tokens internos que no se
              pueden prever.
            </p>
          </section>

          {locked && (
            <Notice tone="warn">
              La clave está protegida: desbloquéala en Conexiones antes de empezar.
            </Notice>
          )}

          <div className="flex justify-end gap-2">
            <Button
              variant="primary"
              disabled={locked}
              onClick={async () => {
                const provider = providerFor(conn, unlocked)
                if (!provider) return
                if (redo)
                  await markForRedo(
                    chosen.filter((n) => !needsSummary(n) && !needsLinks(n)).map((n) => n.id),
                  )
                start({
                  provider,
                  model,
                  ids: chosen.map((n) => n.id),
                  // En local, una petición a la vez (el modelo usa toda la máquina).
                  concurrency: free ? 1 : 3,
                  pricing,
                  free: free || isFree(pricing),
                })
              }}
            >
              Empezar ({plural(estimate.notes, 'nota', 'notas')})
            </Button>
          </div>
        </>
      )}
    </>
  )
}

const PHASE: Record<RunProgress['phase'], string> = {
  idle: 'Preparando…',
  summary: 'Resumiendo y etiquetando…',
  links: 'Buscando notas relacionadas…',
  paused: 'En pausa',
  done: 'Terminado',
  cancelled: 'Cancelado',
  error: 'Detenido por un error',
}

function RunView({ progress }: { progress: RunProgress }) {
  const { pause, resume, cancel, reset, pricing, free } = useEnrichStore()
  const [pausing, setPausing] = useState(false)
  const running = isRunning(progress)
  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0
  const cost = free ? 0 : costOf(progress.usage, pricing)

  return (
    <>
      <div className="space-y-2">
        <div className="flex justify-between gap-3">
          <span className="font-medium text-star-50" aria-live="polite">
            {pausing && running ? 'Pausando (termina la nota en curso)…' : PHASE[progress.phase]}
          </span>
          <span>{pct} %</span>
        </div>
        <div
          role="progressbar"
          aria-label="Progreso del enriquecimiento"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          className="h-2 overflow-hidden rounded-full bg-space-700"
        >
          <div
            className="h-full bg-nebula-500 transition-[width] duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="text-xs text-star-500">
          {formatTokens(progress.usage.inputTokens)} tokens de entrada ·{' '}
          {formatTokens(progress.usage.outputTokens)} de salida
          {cost !== null && ` · coste real: ${cost === 0 ? 'gratis' : formatUsd(cost)}`}
          {progress.failed > 0 &&
            ` · ${plural(progress.failed, 'nota sin respuesta válida', 'notas sin respuesta válida')}`}
        </p>
      </div>

      {progress.waitingMs !== undefined && progress.message && (
        <Notice tone="warn">
          {progress.message} Reintento en {Math.ceil(progress.waitingMs / 1000)} s.
        </Notice>
      )}
      {progress.phase === 'error' && progress.message && (
        <Notice tone="error">{progress.message}</Notice>
      )}
      {progress.phase === 'done' && (
        <Notice tone="ok">
          Listo.{' '}
          {progress.suggested > 0
            ? `${plural(progress.suggested, 'enlace sugerido', 'enlaces sugeridos')}: revísalos abajo o en cada nota.`
            : 'No se han encontrado enlaces nuevos que sugerir.'}
        </Notice>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        {running ? (
          <>
            <Button
              disabled={pausing}
              onClick={() => {
                setPausing(true)
                pause()
              }}
            >
              Pausar
            </Button>
            <Button variant="ghost" onClick={cancel}>
              Cancelar
            </Button>
          </>
        ) : (
          <>
            {(progress.phase === 'paused' || progress.phase === 'error') && (
              <Button
                variant="primary"
                onClick={() => {
                  setPausing(false)
                  resume()
                }}
              >
                Reanudar
              </Button>
            )}
            <Button variant="ghost" onClick={reset}>
              {progress.phase === 'done' ? 'Nuevo lote' : 'Descartar'}
            </Button>
          </>
        )}
      </div>

      {!running && <SuggestionsReview />}
    </>
  )
}

/** Todas las sugerencias pendientes, para aceptarlas o rechazarlas de golpe. */
function SuggestionsReview() {
  const notes = useNotesStore((s) => s.notes)
  const acceptAll = useNotesStore((s) => s.acceptAllSuggestions)
  const rejectAll = useNotesStore((s) => s.rejectAllSuggestions)
  const openNote = useNotesStore((s) => s.selectNote)
  const openSidePanel = useUiStore((s) => s.openSidePanel)
  const closeEnrich = useUiStore((s) => s.closeEnrich)
  const withSuggestions = Object.values(notes).filter((n) => n.suggestedLinks?.length)
  const total = withSuggestions.reduce((s, n) => s + n.suggestedLinks!.length, 0)
  if (!total) return null

  return (
    <section className="space-y-3 border-t border-space-700/70 pt-4" aria-label="Enlaces sugeridos">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-auto font-medium text-star-50">
          {plural(total, 'enlace sugerido', 'enlaces sugeridos')} en{' '}
          {plural(withSuggestions.length, 'nota', 'notas')}
        </h3>
        <Button onClick={() => void acceptAll()}>Aceptar todos</Button>
        <Button variant="ghost" onClick={() => void rejectAll()}>
          Rechazar todos
        </Button>
      </div>
      <ul className="max-h-64 space-y-1 overflow-y-auto">
        {withSuggestions.map((n) => (
          <li key={n.id}>
            <button
              type="button"
              className="w-full rounded-md px-2 py-1.5 text-left hover:bg-space-700"
              onClick={() => {
                openNote(n.id)
                openSidePanel()
                closeEnrich()
              }}
            >
              <span className="text-star-100">{n.title}</span>
              <span className="text-xs text-star-500">
                {' '}
                →{' '}
                {n
                  .suggestedLinks!.map((id) => notes[id]?.title)
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
