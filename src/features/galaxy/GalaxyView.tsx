import {
  Component,
  Suspense,
  lazy,
  useCallback,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { formatDate } from '../../lib/format'
import { plural } from '../../lib/plural'
import { useNotesStore } from '../../stores/notesStore'
import { useUiStore } from '../../stores/uiStore'
import { constellationColors, isLowPower, prefersReducedMotion } from './environment'
import type { FocusRequest } from './GalaxyScene'
import { computeGalaxy } from './layout'

// Three.js pesa: va en su propio fichero y solo se descarga al usar la galaxia.
const GalaxyScene = lazy(() => import('./GalaxyScene'))

/** Si la escena falla (WebGL roto, contexto perdido…), se avisa para usar la lista. */
export class SceneBoundary extends Component<
  { onError: () => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.onError()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

export function SceneLoading({ text }: { text: string }) {
  return (
    <p
      role="status"
      className="absolute inset-0 grid place-items-center text-sm text-star-500 motion-safe:animate-pulse"
    >
      {text}
    </p>
  )
}

const HINT_KEY = 'nebula:galaxy-hint-dismissed'

export function GalaxyView({ onFallback }: { onFallback: () => void }) {
  const notes = useNotesStore((s) => s.notes)
  const selectedId = useNotesStore((s) => s.selectedId)
  const selectNote = useNotesStore((s) => s.selectNote)
  const openSidePanel = useUiStore((s) => s.openSidePanel)

  const layout = useMemo(() => computeGalaxy(Object.values(notes)), [notes])
  const colors = useMemo(() => constellationColors(), [])
  const [reducedMotion] = useState(prefersReducedMotion)
  const [lowPower] = useState(isLowPower)
  const [coarse] = useState(() => matchMedia('(pointer: coarse)').matches)

  const labels = useRef<(HTMLElement | null)[]>([])
  const tooltip = useRef<HTMLDivElement>(null)
  const [hovered, setHovered] = useState<number | null>(null)
  const [focus, setFocus] = useState<FocusRequest | null>(null)
  const [hintOpen, setHintOpen] = useState(() => localStorage.getItem(HINT_KEY) !== '1')
  // En pantallas pequeñas la leyenda empieza plegada para no tapar la galaxia.
  const [legendOpen, setLegendOpen] = useState(() => matchMedia('(min-width: 640px)').matches)

  const onSelect = useCallback(
    (id: string) => {
      selectNote(id)
      openSidePanel()
    },
    [selectNote, openSidePanel],
  )
  const onHover = useCallback((index: number | null, x: number, y: number) => {
    setHovered(index)
    const el = tooltip.current
    if (!el) return
    // Cerca del borde derecho o inferior, el tooltip se pone al otro lado del puntero.
    const left = x + 14 + el.offsetWidth > window.innerWidth ? x - 14 - el.offsetWidth : x + 14
    const top = y + 14 + el.offsetHeight > window.innerHeight ? y - 14 - el.offsetHeight : y + 14
    el.style.transform = `translate(${left}px, ${top}px)`
  }, [])

  const star = hovered !== null ? layout.stars[hovered] : undefined
  const hoveredNote = star ? notes[star.id] : undefined

  return (
    <div className="absolute inset-0">
      <div
        className="absolute inset-0"
        role="img"
        aria-label={`Galaxia con ${plural(layout.stars.length, 'nota', 'notas')} en ${plural(layout.constellations.length, 'constelación', 'constelaciones')}. Usa la leyenda, el buscador o la vista de lista para abrirlas con el teclado.`}
      >
        <SceneBoundary onError={onFallback}>
          <Suspense fallback={<SceneLoading text="Encendiendo estrellas…" />}>
            <GalaxyScene
              mode="galaxy"
              layout={layout}
              colors={colors}
              selectedId={selectedId}
              focus={focus}
              reducedMotion={reducedMotion}
              lowPower={lowPower}
              onSelect={onSelect}
              onHover={onHover}
              labels={labels}
              onContextLost={onFallback}
            />
          </Suspense>
        </SceneBoundary>
      </div>

      {/* Etiquetas de constelación: la escena las coloca encima de cada brazo. */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        {layout.constellations.map((c, i) => (
          <div
            key={c.key}
            ref={(el) => {
              labels.current[i] = el
            }}
            className="absolute top-0 left-0 text-center whitespace-nowrap opacity-0 [text-shadow:0_0_12px_rgb(5_6_13)]"
          >
            <p
              className="text-[11px] font-medium tracking-[0.18em] uppercase"
              style={{ color: colors[c.colorIndex % colors.length] }}
            >
              {c.label}
            </p>
            <p className="text-[11px] text-star-300">{plural(c.count, 'idea', 'ideas')}</p>
          </div>
        ))}
      </div>

      {/* Título de la estrella bajo el puntero. */}
      <div
        ref={tooltip}
        aria-hidden
        className="pointer-events-none fixed top-0 left-0 z-30 max-w-xs rounded-lg border border-space-600/80 bg-space-900/90 px-3 py-2 shadow-xl backdrop-blur-md transition-opacity duration-150"
        style={{ opacity: hoveredNote ? 1 : 0 }}
      >
        {hoveredNote && (
          <>
            <p className="text-sm leading-snug font-medium text-star-50">{hoveredNote.title}</p>
            <p className="mt-0.5 text-[11px] text-star-500">
              {layout.constellations[star!.constellation].label} · {formatDate(hoveredNote.created)}
            </p>
          </>
        )}
      </div>

      {/* Leyenda: también es la forma de moverse por la galaxia con teclado. */}
      <nav
        aria-label="Constelaciones"
        className="absolute bottom-4 left-4 z-10 max-w-[calc(100%-2rem)] rounded-xl border border-space-700/70 bg-space-900/70 p-3 backdrop-blur-md sm:max-w-xs"
      >
        <button
          type="button"
          aria-expanded={legendOpen}
          onClick={() => setLegendOpen((o) => !o)}
          className="flex w-full items-center justify-between gap-3 px-2 pb-1 text-[11px] font-medium tracking-[0.14em] text-star-500 uppercase hover:text-star-100"
        >
          Constelaciones
          <span aria-hidden>{legendOpen ? '−' : '+'}</span>
        </button>
        <ul className="space-y-0.5" hidden={!legendOpen}>
          {layout.constellations.map((c, i) => (
            <li key={c.key}>
              <button
                type="button"
                onClick={() => setFocus({ kind: 'constellation', index: i, nonce: Date.now() })}
                className="flex w-full items-center gap-2.5 rounded-md px-2 py-1 text-left text-xs text-star-300 hover:bg-space-700/70 hover:text-star-50"
              >
                <span
                  aria-hidden
                  className="size-2 shrink-0 rounded-full shadow-[0_0_8px_currentColor]"
                  style={{
                    color: colors[c.colorIndex % colors.length],
                    background: 'currentColor',
                  }}
                />
                <span className="min-w-0 flex-1 truncate">{c.label}</span>
                <span className="text-star-500 tabular-nums">{c.count}</span>
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          hidden={!legendOpen}
          onClick={() => setFocus({ kind: 'reset', nonce: Date.now() })}
          className="mt-2 w-full rounded-md border border-space-600 px-2 py-1 text-xs text-star-300 hover:border-nebula-500/60 hover:text-star-50"
        >
          Ver toda la galaxia
        </button>
      </nav>

      {hintOpen && (
        <div className="absolute right-4 bottom-4 z-10 hidden max-w-xs items-start gap-3 rounded-xl border border-space-700/70 bg-space-900/70 px-4 py-3 text-xs text-star-300 backdrop-blur-md sm:flex">
          <p>
            {coarse
              ? 'Arrastra para girar, pellizca para acercar y toca una estrella para leerla.'
              : 'Arrastra para girar, usa la rueda para acercarte y haz clic en una estrella para leerla. Ctrl+K para buscar.'}
          </p>
          <button
            type="button"
            aria-label="Cerrar ayuda"
            onClick={() => {
              localStorage.setItem(HINT_KEY, '1')
              setHintOpen(false)
            }}
            className="text-star-500 hover:text-star-50"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  )
}
