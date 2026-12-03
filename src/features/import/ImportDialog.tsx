import { useRef, useState, type DragEvent } from 'react'
import { Dialog } from '../../components/Dialog'
import { useUiStore } from '../../stores/uiStore'
import { ImportPreview } from './ImportPreview'
import { readExportFiles, type ReadExportResult } from './readExport'

type Stage =
  | { kind: 'pick'; error?: string }
  | { kind: 'reading' }
  | { kind: 'preview'; result: ReadExportResult }

/** Diálogo de importación: elegir ficheros → vista previa con casillas → importar. */
export function ImportDialog() {
  const close = useUiStore((s) => s.closeImport)
  const [stage, setStage] = useState<Stage>({ kind: 'pick' })

  const handleFiles = async (files: File[]) => {
    if (files.length === 0) return
    setStage({ kind: 'reading' })
    try {
      const result = await readExportFiles(files)
      setStage({ kind: 'preview', result })
    } catch {
      setStage({ kind: 'pick', error: 'No se han podido leer los ficheros.' })
    }
  }

  return (
    <Dialog title="Importar conversaciones" onClose={close}>
      {stage.kind === 'pick' && <PickFiles onFiles={handleFiles} error={stage.error} />}
      {stage.kind === 'reading' && (
        <p className="p-10 text-center text-star-300" role="status">
          Leyendo tus ficheros… (todo ocurre en tu navegador)
        </p>
      )}
      {stage.kind === 'preview' && (
        <ImportPreview
          result={stage.result}
          onBack={() => setStage({ kind: 'pick' })}
          onDone={close}
        />
      )}
    </Dialog>
  )
}

function PickFiles({ onFiles, error }: { onFiles: (files: File[]) => void; error?: string }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    onFiles([...e.dataTransfer.files])
  }

  return (
    <div className="space-y-5 overflow-y-auto p-5">
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex flex-col items-center gap-3 rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
          dragging ? 'border-nebula-400 bg-nebula-500/10' : 'border-space-600 bg-space-800/40'
        }`}
      >
        <p className="text-star-100">Arrastra aquí los ZIP de tu exportación</p>
        <p className="text-sm text-star-500">
          Puedes soltar varios a la vez. No salen de tu ordenador.
        </p>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="mt-2 rounded-lg bg-nebula-500 px-4 py-2 text-sm font-medium text-white hover:bg-nebula-400"
        >
          Elegir ficheros
        </button>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".zip,.json,application/zip,application/json"
          aria-label="Ficheros de exportación"
          className="hidden"
          onChange={(e) => {
            onFiles([...(e.target.files ?? [])])
            e.target.value = ''
          }}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}
      <details className="rounded-lg bg-space-800/50 px-4 py-3 text-sm text-star-300">
        <summary className="cursor-pointer text-star-100">¿Cómo consigo mi exportación?</summary>
        <div className="mt-3 space-y-3">
          <p>
            <strong className="text-star-100">Claude:</strong> Ajustes → Privacidad → Exportar
            datos. Te llega un correo con varios enlaces (caducan en 24 h). Descarga al menos{' '}
            <code>conversations</code>; <code>projects</code> y <code>memories</code> también se
            importan. Los demás se pueden soltar igualmente: se ignoran.
          </p>
          <p>
            <strong className="text-star-100">ChatGPT:</strong> Ajustes → Controles de datos →
            Exportar datos. Te llega un correo con un enlace a un único ZIP: súbelo tal cual (las
            imágenes y audios que trae no se importan).
          </p>
        </div>
      </details>
    </div>
  )
}
