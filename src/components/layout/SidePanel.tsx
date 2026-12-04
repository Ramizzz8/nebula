import { useEffect } from 'react'
import { NoteReader } from '../../features/notes/NoteReader'
import { useNotesStore } from '../../stores/notesStore'
import { useUiStore } from '../../stores/uiStore'
import { CloseIcon } from '../icons'
import { SIDE_PANEL_ID } from './TopBar'

/**
 * Panel lateral: aquí se abrirá la nota seleccionada (Fase 3) o la de la
 * estrella pulsada en la galaxia (Fase 5). En escritorio empuja la vista;
 * en móvil se superpone a pantalla completa.
 */
export function SidePanel() {
  const open = useUiStore((s) => s.sidePanelOpen)
  const close = useUiStore((s) => s.closeSidePanel)
  const note = useNotesStore((s) => (s.selectedId ? s.notes[s.selectedId] : undefined))

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) close()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, close])

  if (!open) return null

  return (
    <aside
      id={SIDE_PANEL_ID}
      aria-label="Panel lateral"
      className="absolute inset-0 z-10 flex flex-col border-l border-space-700/70 bg-space-900/95 backdrop-blur-md md:static md:w-[32rem] md:shrink-0 lg:w-[38rem]"
    >
      <div className="flex h-12 items-center justify-between border-b border-space-700/70 px-4">
        <h2 className="text-sm font-medium text-star-300">Nota</h2>
        <button
          type="button"
          onClick={close}
          aria-label="Cerrar panel lateral"
          className="grid size-8 place-items-center rounded-md text-star-500 hover:bg-space-700 hover:text-star-50"
        >
          <CloseIcon />
        </button>
      </div>
      {note ? (
        <NoteReader note={note} />
      ) : (
        <div className="flex flex-1 items-center justify-center p-6 text-center text-sm text-star-500">
          Selecciona una nota o una estrella para leerla aquí.
        </div>
      )}
    </aside>
  )
}
