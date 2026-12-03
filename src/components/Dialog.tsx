import { useEffect, useId, useRef, type ReactNode } from 'react'
import { CloseIcon } from './icons'

/**
 * Diálogo modal reutilizable: título, botón de cerrar, cierre con Escape y
 * foco inicial en el propio diálogo (para lectores de pantalla y teclado).
 */
export function Dialog({
  title,
  onClose,
  children,
  size = 'lg',
}: {
  title: string
  onClose: () => void
  children: ReactNode
  size?: 'md' | 'lg'
}) {
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    panelRef.current?.focus()
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-space-950/70 p-3 backdrop-blur-sm sm:p-6">
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`flex max-h-full w-full flex-col overflow-hidden rounded-2xl border border-space-700 bg-space-900 shadow-2xl outline-none ${size === 'lg' ? 'max-w-3xl' : 'max-w-xl'}`}
      >
        <div className="flex items-center justify-between border-b border-space-700/70 px-5 py-3">
          <h2 id={titleId} className="text-base font-semibold text-star-50">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="grid size-8 place-items-center rounded-md text-star-500 hover:bg-space-700 hover:text-star-50"
          >
            <CloseIcon />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
