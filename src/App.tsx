import { MainView } from './components/layout/MainView'
import { SidePanel } from './components/layout/SidePanel'
import { TopBar } from './components/layout/TopBar'
import { ImportDialog } from './features/import/ImportDialog'
import { useSearchIndexSync } from './features/search/useSearch'
import { VaultDialog } from './features/vault/VaultDialog'
import { useEffect } from 'react'
import { useNotesStore } from './stores/notesStore'
import { useUiStore } from './stores/uiStore'

function App() {
  const importOpen = useUiStore((s) => s.importOpen)
  const vaultOpen = useUiStore((s) => s.vaultOpen)
  const load = useNotesStore((s) => s.load)

  // Al arrancar, recupera las notas guardadas en el navegador.
  useEffect(() => {
    void load()
  }, [load])
  // El índice de búsqueda sigue a las notas.
  useSearchIndexSync()

  return (
    <div className="flex h-full flex-col">
      <TopBar />
      <div className="relative flex min-h-0 flex-1">
        <MainView />
        <SidePanel />
      </div>
      {importOpen && <ImportDialog />}
      {vaultOpen && <VaultDialog />}
    </div>
  )
}

export default App
