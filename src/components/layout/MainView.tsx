import { useState } from 'react'
import { supportsWebGL } from '../../features/galaxy/environment'
import { GalaxyView } from '../../features/galaxy/GalaxyView'
import { Welcome } from '../../features/galaxy/Welcome'
import { NotesList } from '../../features/notes/NotesList'
import { NotesStatus } from '../../features/notes/NotesStatus'
import { useNotesStore } from '../../stores/notesStore'
import { useUiStore, type MainViewMode } from '../../stores/uiStore'

const VIEWS: { mode: MainViewMode; label: string }[] = [
  { mode: 'galaxy', label: 'Galaxia' },
  { mode: 'list', label: 'Lista' },
]

/**
 * Vista principal. Sin notas: bienvenida con el logo de partículas. Con
 * notas: la galaxia (o la lista, a elección; y siempre que no haya WebGL).
 */
export function MainView() {
  const hasNotes = useNotesStore((s) => Object.keys(s.notes).length > 0)
  const hydrated = useNotesStore((s) => s.hydrated)
  const mainView = useUiStore((s) => s.mainView)
  const setMainView = useUiStore((s) => s.setMainView)
  const [sceneFailed, setSceneFailed] = useState(false)
  const canGalaxy = supportsWebGL() && !sceneFailed
  const mode = canGalaxy ? mainView : 'list'

  return (
    <main className="relative isolate flex min-w-0 flex-1 overflow-hidden starfield">
      {!hydrated ? null : !hasNotes ? (
        <Welcome />
      ) : (
        <>
          {mode === 'galaxy' ? (
            <GalaxyView onFallback={() => setSceneFailed(true)} />
          ) : (
            <div className={`flex min-h-0 flex-1 p-4 sm:p-6 ${canGalaxy ? 'pt-16 sm:pt-16' : ''}`}>
              <NotesList />
            </div>
          )}
          {canGalaxy && (
            <div
              role="group"
              aria-label="Vista"
              className="absolute top-4 left-4 z-20 flex rounded-lg border border-space-700/80 bg-space-900/80 p-0.5 text-xs backdrop-blur-md"
            >
              {VIEWS.map((v) => (
                <button
                  key={v.mode}
                  type="button"
                  aria-pressed={mode === v.mode}
                  onClick={() => setMainView(v.mode)}
                  className="rounded-md px-3 py-1.5 text-star-300 transition-colors hover:text-star-50 aria-pressed:bg-nebula-500/20 aria-pressed:text-nebula-300"
                >
                  {v.label}
                </button>
              ))}
            </div>
          )}
          {sceneFailed && (
            <p
              role="status"
              className="absolute right-4 bottom-4 z-20 max-w-xs rounded-lg bg-space-900/90 px-3 py-2 text-xs text-star-300"
            >
              La galaxia no está disponible en este navegador o tarjeta gráfica; se muestra la
              lista.
            </p>
          )}
          <NotesStatus />
        </>
      )}
    </main>
  )
}
