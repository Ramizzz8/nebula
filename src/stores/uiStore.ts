import { create } from 'zustand'
import { isSoftwareRenderer, supportsWebGL } from '../features/galaxy/environment'

/**
 * Estado de la interfaz (no de los datos). Zustand porque es un store global
 * sin providers ni boilerplate: cualquier componente lee solo lo que necesita
 * y solo se vuelve a renderizar si eso cambia.
 */
export type MainViewMode = 'galaxy' | 'list'

const VIEW_KEY = 'nebula:main-view'

/** La vista que eligió el usuario la última vez; si no, la galaxia (sin GPU, la lista). */
function initialView(): MainViewMode {
  const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(VIEW_KEY) : null
  if (saved === 'galaxy' || saved === 'list') return saved
  return supportsWebGL() && !isSoftwareRenderer() ? 'galaxy' : 'list'
}

type UiState = {
  /** Vista principal con notas: la galaxia 3D o la lista. */
  mainView: MainViewMode
  setMainView: (mode: MainViewMode) => void
  sidePanelOpen: boolean
  openSidePanel: () => void
  closeSidePanel: () => void
  toggleSidePanel: () => void
  importOpen: boolean
  openImport: () => void
  closeImport: () => void
  vaultOpen: boolean
  openVault: () => void
  closeVault: () => void
  aiOpen: boolean
  openAi: () => void
  closeAi: () => void
  enrichOpen: boolean
  openEnrich: () => void
  closeEnrich: () => void
}

export const useUiStore = create<UiState>()((set) => ({
  mainView: initialView(),
  setMainView: (mainView) => {
    localStorage.setItem(VIEW_KEY, mainView)
    set({ mainView })
  },
  sidePanelOpen: false,
  openSidePanel: () => set({ sidePanelOpen: true }),
  closeSidePanel: () => set({ sidePanelOpen: false }),
  toggleSidePanel: () => set((state) => ({ sidePanelOpen: !state.sidePanelOpen })),
  importOpen: false,
  openImport: () => set({ importOpen: true }),
  closeImport: () => set({ importOpen: false }),
  vaultOpen: false,
  openVault: () => set({ vaultOpen: true }),
  closeVault: () => set({ vaultOpen: false }),
  aiOpen: false,
  openAi: () => set({ aiOpen: true }),
  closeAi: () => set({ aiOpen: false }),
  enrichOpen: false,
  openEnrich: () => set({ enrichOpen: true }),
  closeEnrich: () => set({ enrichOpen: false }),
}))
