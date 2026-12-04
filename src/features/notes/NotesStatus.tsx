import { useEffect } from 'react'
import { useNotesStore } from '../../stores/notesStore'

/** Avisos sobre los datos (error al guardar, resultado de la última importación). */
export function NotesStatus() {
  const lastImport = useNotesStore((s) => s.lastImport)
  const clearLastImport = useNotesStore((s) => s.clearLastImport)
  const storageError = useNotesStore((s) => s.storageError)
  // El resumen de la importación se va solo; los errores se quedan.
  useEffect(() => {
    if (!lastImport) return
    const t = setTimeout(clearLastImport, 8000)
    return () => clearTimeout(t)
  }, [lastImport, clearLastImport])
  if (!storageError && !lastImport) return null
  return (
    <div className="pointer-events-none absolute inset-x-0 top-16 z-20 mx-auto w-full max-w-xl space-y-2 px-4">
      {storageError && (
        <p
          role="alert"
          className="pointer-events-auto rounded-lg bg-red-950/90 px-4 py-2 text-sm text-red-200 backdrop-blur-md"
        >
          {storageError}
        </p>
      )}
      {lastImport && (
        <div
          role="status"
          className="pointer-events-auto flex items-center justify-between gap-3 rounded-lg border border-nebula-500/30 bg-space-900/90 px-4 py-2 text-sm text-star-100 backdrop-blur-md"
        >
          <span>
            Importación hecha: {lastImport.added} nuevas, {lastImport.updated} actualizadas
            {lastImport.unchanged ? `, ${lastImport.unchanged} sin cambios` : ''}.
          </span>
          <button
            type="button"
            onClick={clearLastImport}
            className="text-star-500 hover:text-star-50"
            aria-label="Cerrar aviso"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  )
}
