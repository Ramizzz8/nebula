import { NotesList } from '../../features/notes/NotesList'
import { useNotesStore } from '../../stores/notesStore'
import { useUiStore } from '../../stores/uiStore'

/**
 * Vista principal. Sin notas: bienvenida. Con notas: lista provisional
 * (en la Fase 5 aquí vive la galaxia y en la Fase 6 el panel de inicio).
 */
export function MainView() {
  const hasNotes = useNotesStore((s) => Object.keys(s.notes).length > 0)
  const hydrated = useNotesStore((s) => s.hydrated)
  const openImport = useUiStore((s) => s.openImport)
  const openVault = useUiStore((s) => s.openVault)

  return (
    <main className="relative flex min-w-0 flex-1 overflow-hidden starfield p-4 sm:p-6">
      {!hydrated ? null : hasNotes ? (
        <NotesList />
      ) : (
        <div className="m-auto max-w-md text-center">
          <div className="mx-auto mb-6 size-24 rounded-full bg-[radial-gradient(circle,var(--color-star-50)_0%,var(--color-nebula-400)_25%,color-mix(in_oklab,var(--color-nebula-600)_40%,transparent)_55%,transparent_72%)] blur-[1px]" />
          <h1 className="text-3xl font-semibold tracking-tight text-star-50">Nebula</h1>
          <p className="mt-3 text-star-300">
            Tu segunda memoria: importa tus conversaciones con IA y explóralas como una galaxia.
          </p>
          <p className="mt-1 text-sm text-star-500">Todo se queda en tu ordenador.</p>
          <button
            type="button"
            onClick={openImport}
            className="mt-8 rounded-lg bg-nebula-500 px-5 py-2.5 text-sm font-medium text-white shadow-[0_0_24px_-4px_var(--color-nebula-500)] transition-colors hover:bg-nebula-400"
          >
            Importar conversaciones
          </button>
          <button
            type="button"
            onClick={openVault}
            className="mt-3 block w-full text-sm text-star-300 hover:text-nebula-300"
          >
            o abrir un vault de Obsidian
          </button>
        </div>
      )}
    </main>
  )
}
