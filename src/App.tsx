import { MainView } from './components/layout/MainView'
import { SidePanel } from './components/layout/SidePanel'
import { TopBar } from './components/layout/TopBar'
import { ImportDialog } from './features/import/ImportDialog'
import { useUiStore } from './stores/uiStore'

function App() {
  const importOpen = useUiStore((s) => s.importOpen)
  return (
    <div className="flex h-full flex-col">
      <TopBar />
      <div className="relative flex min-h-0 flex-1">
        <MainView />
        <SidePanel />
      </div>
      {importOpen && <ImportDialog />}
    </div>
  )
}

export default App
