/**
 * Partes de la File System Access API que TypeScript aún no declara.
 * Solo existen en navegadores Chromium (Chrome, Edge…); el código comprueba
 * `'showDirectoryPicker' in window` antes de usarlas.
 * https://developer.mozilla.org/docs/Web/API/Window/showDirectoryPicker
 */
type FileSystemPermissionMode = 'read' | 'readwrite'

interface Window {
  showDirectoryPicker?: (options?: {
    id?: string
    mode?: FileSystemPermissionMode
    startIn?: FileSystemHandle | 'documents' | 'desktop' | 'downloads'
  }) => Promise<FileSystemDirectoryHandle>
}

interface FileSystemHandle {
  queryPermission?: (d?: { mode?: FileSystemPermissionMode }) => Promise<PermissionState>
  requestPermission?: (d?: { mode?: FileSystemPermissionMode }) => Promise<PermissionState>
}
