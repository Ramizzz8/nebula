import { create } from 'zustand'

/**
 * Estado de la interfaz (no de los datos). Zustand porque es un store global
 * sin providers ni boilerplate: cualquier componente lee solo lo que necesita
 * y solo se vuelve a renderizar si eso cambia.
 */
type UiState = {
  sidePanelOpen: boolean
  openSidePanel: () => void
  closeSidePanel: () => void
  toggleSidePanel: () => void
  importOpen: boolean
  openImport: () => void
  closeImport: () => void
}

export const useUiStore = create<UiState>()((set) => ({
  sidePanelOpen: false,
  openSidePanel: () => set({ sidePanelOpen: true }),
  closeSidePanel: () => set({ sidePanelOpen: false }),
  toggleSidePanel: () => set((state) => ({ sidePanelOpen: !state.sidePanelOpen })),
  importOpen: false,
  openImport: () => set({ importOpen: true }),
  closeImport: () => set({ importOpen: false }),
}))
