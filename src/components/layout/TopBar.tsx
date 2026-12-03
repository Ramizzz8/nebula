import { useUiStore } from '../../stores/uiStore'
import { NebulaLogo, PanelRightIcon, SearchIcon, SettingsIcon } from '../icons'

export const SIDE_PANEL_ID = 'side-panel'

export function TopBar() {
  const sidePanelOpen = useUiStore((s) => s.sidePanelOpen)
  const toggleSidePanel = useUiStore((s) => s.toggleSidePanel)
  const openImport = useUiStore((s) => s.openImport)
  const openVault = useUiStore((s) => s.openVault)

  return (
    <header className="relative z-20 flex h-14 shrink-0 items-center gap-3 border-b border-space-700/70 bg-space-900/80 px-3 backdrop-blur-md sm:gap-4 sm:px-4">
      <a href="/" className="flex items-center gap-2 rounded-md" aria-label="Nebula, inicio">
        <NebulaLogo />
        <span className="hidden text-lg font-semibold tracking-tight text-star-50 sm:inline">
          Nebula
        </span>
      </a>

      {/* El buscador se conecta en la Fase 3 (MiniSearch). */}
      <div className="relative mx-auto w-full max-w-xl">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-star-500" />
        <input
          type="search"
          aria-label="Buscar en tu memoria"
          placeholder="Buscar en tu memoria…"
          disabled
          title="Disponible cuando importes tus notas"
          className="h-9 w-full rounded-lg border border-space-700 bg-space-800/80 pr-3 pl-10 text-sm text-star-100 placeholder:text-star-500 disabled:cursor-not-allowed disabled:opacity-60"
        />
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={openImport}
          className="mr-1 h-9 rounded-lg border border-space-600 px-3 text-sm text-star-100 transition-colors hover:border-nebula-500/60 hover:bg-space-700"
        >
          Importar
        </button>
        <button
          type="button"
          onClick={openVault}
          className="mr-1 h-9 rounded-lg border border-space-600 px-3 text-sm text-star-100 transition-colors hover:border-nebula-500/60 hover:bg-space-700"
        >
          Vault
        </button>
        <button
          type="button"
          className="grid size-9 place-items-center rounded-lg text-star-300 transition-colors hover:bg-space-700 hover:text-star-50 disabled:cursor-not-allowed disabled:opacity-50"
          aria-label="Ajustes"
          title="Ajustes (próximamente)"
          disabled
        >
          <SettingsIcon />
        </button>
        <button
          type="button"
          onClick={toggleSidePanel}
          aria-expanded={sidePanelOpen}
          aria-controls={SIDE_PANEL_ID}
          aria-label={sidePanelOpen ? 'Cerrar panel lateral' : 'Abrir panel lateral'}
          className="grid size-9 place-items-center rounded-lg text-star-300 transition-colors hover:bg-space-700 hover:text-star-50 aria-expanded:bg-space-700 aria-expanded:text-nebula-300"
        >
          <PanelRightIcon />
        </button>
      </div>
    </header>
  )
}
