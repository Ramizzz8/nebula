import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Dialog } from '../../components/Dialog'
import { getSetting, setSetting } from '../../lib/db'
import { plural } from '../../lib/plural'
import { useAiStore } from '../../stores/aiStore'
import { useNotesStore } from '../../stores/notesStore'
import { useUiStore } from '../../stores/uiStore'
import { ImportPreview } from '../import/ImportPreview'
import type { ReadExportResult } from '../import/readExport'
import {
  buildVaultFiles,
  downloadBlob,
  vaultToZip,
  writeVaultToDirectory,
  type WriteReport,
} from './exportVault'
import { readVaultFromDirectory, readVaultFromFileList, readVaultFromZip } from './readVault'

const VAULT_DIR_KEY = 'vaultDirectory'
const supportsFolders = () => typeof window !== 'undefined' && 'showDirectoryPicker' in window

type View =
  | { kind: 'menu' }
  | { kind: 'reading' }
  | { kind: 'preview'; result: ReadExportResult }
  | { kind: 'confirm-delete' }

type Message = { tone: 'ok' | 'warn' | 'error'; text: string }

const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError'

/** Pide (si hace falta) permiso de escritura sobre una carpeta guardada. */
async function ensureWritable(handle: FileSystemDirectoryHandle): Promise<boolean> {
  const opts = { mode: 'readwrite' as const }
  if ((await handle.queryPermission?.(opts)) === 'granted') return true
  return (await handle.requestPermission?.(opts)) === 'granted'
}

export function VaultDialog() {
  const close = useUiStore((s) => s.closeVault)
  const notes = useNotesStore((s) => s.notes)
  const clearAll = useNotesStore((s) => s.clearAll)
  const count = Object.keys(notes).length

  const [view, setView] = useState<View>({ kind: 'menu' })
  const [message, setMessage] = useState<Message | null>(null)
  const [busy, setBusy] = useState(false)
  const [savedDir, setSavedDir] = useState<FileSystemDirectoryHandle | null>(null)
  const [conflicts, setConflicts] = useState<{
    dir: FileSystemDirectoryHandle
    paths: string[]
  } | null>(null)
  const folderInput = useRef<HTMLInputElement>(null)
  const zipInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void getSetting<FileSystemDirectoryHandle>(VAULT_DIR_KEY).then((h) => setSavedDir(h ?? null))
  }, [])

  const run = async (task: () => Promise<void>) => {
    setBusy(true)
    setMessage(null)
    try {
      await task()
    } catch (e) {
      if (!isAbort(e)) setMessage({ tone: 'error', text: 'Algo ha fallado. Inténtalo de nuevo.' })
    } finally {
      setBusy(false)
    }
  }

  const reportSave = (dir: FileSystemDirectoryHandle, r: WriteReport) => {
    setConflicts(r.conflicts.length ? { dir, paths: r.conflicts } : null)
    const base = `Guardado en «${dir.name}»: ${plural(r.written, 'fichero escrito', 'ficheros escritos')}, ${r.unchanged} sin cambios.`
    setMessage(
      r.conflicts.length
        ? {
            tone: 'warn',
            text: `${base} ${plural(r.conflicts.length, 'nota no se ha sobrescrito', 'notas no se han sobrescrito')} porque en la carpeta tienen otro contenido (¿las has editado en Obsidian?).`,
          }
        : { tone: 'ok', text: base },
    )
  }

  const saveTo = (pick: boolean) =>
    run(async () => {
      let dir = pick ? null : savedDir
      if (!dir) {
        dir = await window.showDirectoryPicker!({ id: 'nebula-vault', mode: 'readwrite' })
      } else if (!(await ensureWritable(dir))) {
        setMessage({ tone: 'error', text: 'Sin permiso para escribir en esa carpeta.' })
        return
      }
      const report = await writeVaultToDirectory(dir, buildVaultFiles(Object.values(notes)))
      await setSetting(VAULT_DIR_KEY, dir)
      setSavedDir(dir)
      reportSave(dir, report)
    })

  const overwriteConflicts = () =>
    run(async () => {
      if (!conflicts) return
      const report = await writeVaultToDirectory(
        conflicts.dir,
        buildVaultFiles(Object.values(notes)),
        new Set(conflicts.paths),
      )
      reportSave(conflicts.dir, report)
    })

  const downloadZip = () =>
    run(async () => {
      const blob = await vaultToZip(buildVaultFiles(Object.values(notes)))
      downloadBlob(blob, `nebula-vault-${new Date().toISOString().slice(0, 10)}.zip`)
      setMessage({
        tone: 'ok',
        text: 'ZIP descargado. Descomprímelo y ábrelo en Obsidian como vault.',
      })
    })

  const preview = async (read: () => Promise<ReadExportResult>) => {
    setView({ kind: 'reading' })
    try {
      setView({ kind: 'preview', result: await read() })
    } catch (e) {
      setView({ kind: 'menu' })
      if (!isAbort(e)) setMessage({ tone: 'error', text: 'No se ha podido leer el vault.' })
    }
  }

  const openFolder = async () => {
    if (!supportsFolders()) {
      folderInput.current?.click()
      return
    }
    let dir: FileSystemDirectoryHandle
    try {
      dir = await window.showDirectoryPicker!({ id: 'nebula-vault', mode: 'readwrite' })
    } catch (e) {
      if (!isAbort(e)) setMessage({ tone: 'error', text: 'No se ha podido abrir la carpeta.' })
      return
    }
    // La carpeta abierta pasa a ser donde se guarda el vault.
    await setSetting(VAULT_DIR_KEY, dir)
    setSavedDir(dir)
    await preview(() => readVaultFromDirectory(dir))
  }

  if (view.kind === 'reading') {
    return (
      <Dialog title="Vault" onClose={close} size="md">
        <p role="status" className="p-10 text-center text-star-300">
          Leyendo el vault…
        </p>
      </Dialog>
    )
  }
  if (view.kind === 'preview') {
    return (
      <Dialog title="Abrir vault" onClose={close}>
        <ImportPreview
          result={view.result}
          onBack={() => setView({ kind: 'menu' })}
          onDone={close}
        />
      </Dialog>
    )
  }
  if (view.kind === 'confirm-delete') {
    return (
      <Dialog title="Borrar todos mis datos" onClose={close} size="md">
        <div className="space-y-4 p-5 text-sm text-star-300">
          <p>
            Se borrarán de este navegador{' '}
            <strong className="text-star-50">{plural(count, 'nota', 'notas')}</strong> y los ajustes
            guardados (también las conexiones y claves de IA).{' '}
            <strong className="text-star-50">No se puede deshacer.</strong>
          </p>
          <p>Los ficheros que hayas guardado en tu disco o descargado en ZIP no se tocan.</p>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setView({ kind: 'menu' })}
              className="rounded-lg px-4 py-2 text-star-300 hover:text-star-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={async () => {
                await clearAll()
                // Los ajustes borrados incluyen las conexiones de IA.
                await useAiStore.getState().load()
                setSavedDir(null)
                setConflicts(null)
                setView({ kind: 'menu' })
                setMessage({
                  tone: 'ok',
                  text: 'Se han borrado todos tus datos de este navegador.',
                })
              }}
              className="rounded-lg bg-red-500/90 px-4 py-2 font-medium text-white hover:bg-red-500"
            >
              Sí, borrar todo
            </button>
          </div>
        </div>
      </Dialog>
    )
  }

  return (
    <Dialog title="Vault" onClose={close} size="md">
      <div className="space-y-6 overflow-y-auto p-5 text-sm">
        {message && (
          <div
            role="status"
            className={`rounded-lg px-3 py-2 ${
              message.tone === 'ok'
                ? 'bg-nebula-500/10 text-star-100'
                : message.tone === 'warn'
                  ? 'bg-amber-400/10 text-amber-100'
                  : 'bg-red-500/10 text-red-200'
            }`}
          >
            <p>{message.text}</p>
            {conflicts && message.tone === 'warn' && (
              <button
                type="button"
                onClick={overwriteConflicts}
                disabled={busy}
                className="mt-2 text-amber-200 underline hover:text-amber-50"
              >
                Sobrescribir {plural(conflicts.paths.length, 'esa nota', 'esas notas')} con la
                versión de Nebula
              </button>
            )}
          </div>
        )}

        <Section
          title="Guardar como vault de Obsidian"
          hint="Una carpeta de ficheros .md con enlaces [[...]] que puedes abrir en Obsidian."
        >
          {supportsFolders() && (
            <>
              {savedDir && (
                <Action onClick={() => saveTo(false)} disabled={busy || count === 0} primary>
                  Guardar en «{savedDir.name}»
                </Action>
              )}
              <Action
                onClick={() => saveTo(true)}
                disabled={busy || count === 0}
                primary={!savedDir}
              >
                {savedDir ? 'Guardar en otra carpeta…' : 'Guardar en una carpeta…'}
              </Action>
            </>
          )}
          <Action onClick={downloadZip} disabled={busy || count === 0}>
            Descargar ZIP
          </Action>
          {!supportsFolders() && (
            <p className="w-full text-xs text-star-500">
              Tu navegador no permite escribir en carpetas; usa el ZIP (o Chrome/Edge para guardar
              directamente).
            </p>
          )}
        </Section>

        <Section
          title="Abrir un vault existente"
          hint="Se leen todos los .md, sus propiedades y sus [[enlaces]]. Las notas que ya tenías no se duplican."
        >
          <Action onClick={openFolder} disabled={busy}>
            Elegir carpeta…
          </Action>
          <Action onClick={() => zipInput.current?.click()} disabled={busy}>
            Subir ZIP…
          </Action>
          <input
            ref={folderInput}
            type="file"
            className="hidden"
            aria-label="Carpeta del vault"
            {...{ webkitdirectory: '' }}
            onChange={(e) => {
              const files = [...(e.target.files ?? [])]
              e.target.value = ''
              if (files.length) void preview(() => readVaultFromFileList(files))
            }}
          />
          <input
            ref={zipInput}
            type="file"
            accept=".zip,application/zip"
            className="hidden"
            aria-label="ZIP del vault"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void preview(() => readVaultFromZip(file))
            }}
          />
        </Section>

        <Section
          title="Tus datos"
          hint={`Nebula guarda ${plural(count, 'nota', 'notas')} solo en este navegador (IndexedDB). Nada se envía a ningún servidor.`}
        >
          <Action onClick={() => setView({ kind: 'confirm-delete' })} disabled={busy} danger>
            Borrar todos mis datos
          </Action>
        </Section>
      </div>
    </Dialog>
  )
}

function Section({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="font-medium text-star-50">{title}</h3>
      <p className="text-star-500">{hint}</p>
      <div className="flex flex-wrap gap-2 pt-1">{children}</div>
    </section>
  )
}

function Action({
  children,
  onClick,
  disabled,
  primary,
  danger,
}: {
  children: ReactNode
  onClick: () => void
  disabled?: boolean
  primary?: boolean
  danger?: boolean
}) {
  const style = danger
    ? 'border border-red-400/40 text-red-200 hover:bg-red-500/10'
    : primary
      ? 'bg-nebula-500 text-white hover:bg-nebula-400'
      : 'border border-space-600 text-star-100 hover:border-nebula-500/60 hover:bg-space-700'
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`rounded-lg px-3.5 py-2 transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${style}`}
    >
      {children}
    </button>
  )
}
