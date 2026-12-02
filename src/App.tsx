import { MainView } from './components/layout/MainView'
import { SidePanel } from './components/layout/SidePanel'
import { TopBar } from './components/layout/TopBar'

function App() {
  return (
    <div className="flex h-full flex-col">
      <TopBar />
      <div className="relative flex min-h-0 flex-1">
        <MainView />
        <SidePanel />
      </div>
    </div>
  )
}

export default App
