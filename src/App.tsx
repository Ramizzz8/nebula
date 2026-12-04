import { MainView } from './components/layout/MainView'
import { SidePanel } from './components/layout/SidePanel'
import { TopBar } from './components/layout/TopBar'
import { ImportDialog } from './features/import/ImportDialog'
import { useSearchIndexSync } from './features/search/useSearch'
import { VaultDialog } from './features/vault/VaultDialog'
import { AISettingsDialog } from './features/ai/AISettingsDialog'
import { EnrichDialog } from './features/enrich/EnrichDialog'
import { useAiStore } from './stores/aiStore'
import { useEffect } from 'react'
import { useNotesStore } from './stores/notesStore'
import { useUiStore } from './stores/uiStore'

function App() {
  const importOpen = useUiStore((s) => s.importOpen)
  const vaultOpen = useUiStore((s) => s.vaultOpen)
  const aiOpen = useUiStore((s) => s.aiOpen)
  const enrichOpen = useUiStore((s) => s.enrichOpen)
  const load = useNotesStore((s) => s.load)
  const loadAi = useAiStore((s) => s.load)

  // Al arrancar, recupera las notas y las conexiones de IA guardadas en el navegador.
  useEffect(() => {
    void load()
    void loadAi()
  }, [load, loadAi])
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
      {aiOpen && <AISettingsDialog />}
      {enrichOpen && <EnrichDialog />}
    </div>
  )
}

export default App
