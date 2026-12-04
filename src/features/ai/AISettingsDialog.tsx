import { useRef, useState } from 'react'
import { Dialog } from '../../components/Dialog'
import { Button, Field, Notice, inputClass } from '../../components/ui'
import { isLocked, missingKey, providerFor, useAiStore } from '../../stores/aiStore'
import { useUiStore } from '../../stores/uiStore'
import { AIError } from './errors'
import { ModelPicker } from './ModelPicker'
import { PRESETS, presetById } from './presets'
import { createProvider, testConnection } from './provider'
import type { Connection, Model, PresetId } from './types'

type Draft = {
  id: string
  isNew: boolean
  name: string
  preset: PresetId
  baseUrl: string
  apiKey: string
  protect: boolean
  password: string
  models: Connection['models']
}

type Test =
  | { state: 'idle' }
  | { state: 'testing' }
  | { state: 'ok'; count: number; reply?: string }
  | { state: 'error'; message: string }

const newDraft = (preset: PresetId): Draft => {
  const p = presetById(preset)
  return {
    id: crypto.randomUUID(),
    isNew: true,
    name: p.name,
    preset,
    baseUrl: p.baseUrl,
    apiKey: '',
    protect: false,
    password: '',
    models: {},
  }
}

/**
 * Conexiones de IA: cada usuario trae la suya (sección 5 del plan). Elegir
 * proveedor → clave o URL → "Probar conexión" → modelo para cada tarea.
 */
export function AISettingsDialog() {
  const close = useUiStore((s) => s.closeAi)
  const connections = useAiStore((s) => s.connections)
  const activeId = useAiStore((s) => s.activeId)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  if (draft)
    return (
      <Dialog title={draft.isNew ? 'Conectar una IA' : `Editar «${draft.name}»`} onClose={close}>
        <ConnectionForm
          draft={draft}
          setDraft={setDraft}
          onDone={(text) => {
            setDraft(null)
            setMessage(text)
          }}
        />
      </Dialog>
    )

  return (
    <Dialog title="Conexiones de IA" onClose={close}>
      <div className="space-y-5 overflow-y-auto p-5 text-sm text-star-300">
        <p>
          Nebula no trae ninguna IA incluida: conectas la tuya. Las peticiones van{' '}
          <strong className="text-star-100">directamente de tu navegador al proveedor</strong>, sin
          pasar por ningún servidor de Nebula. Importar, buscar, leer y la galaxia funcionan sin IA.
        </p>
        {message && <Notice tone="ok">{message}</Notice>}

        {connections.length > 0 ? (
          <ul className="space-y-2" aria-label="Conexiones guardadas">
            {connections.map((c) => (
              <ConnectionRow
                key={c.id}
                conn={c}
                active={c.id === activeId}
                onEdit={() =>
                  setDraft({
                    id: c.id,
                    isNew: false,
                    name: c.name,
                    preset: c.preset,
                    baseUrl: c.baseUrl,
                    apiKey: '',
                    protect: !!c.encryptedKey,
                    password: '',
                    models: c.models,
                  })
                }
              />
            ))}
          </ul>
        ) : (
          <Notice tone="info">Todavía no hay ninguna conexión.</Notice>
        )}

        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => setDraft(newDraft('openrouter'))}>
            Añadir conexión
          </Button>
          {connections.some((c) => c.apiKey || c.encryptedKey) && (
            <Button variant="ghost" onClick={() => setConfirmClear(true)}>
              Borrar todas las claves…
            </Button>
          )}
        </div>

        {confirmClear && (
          <div className="space-y-3 rounded-lg border border-red-500/30 p-4">
            <p>
              Se borrarán las claves de todas las conexiones de este navegador. Las conexiones
              quedan, pero tendrás que volver a pegar la clave para usarlas.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setConfirmClear(false)}>
                Cancelar
              </Button>
              <Button
                variant="danger"
                onClick={async () => {
                  await useAiStore.getState().clearKeys()
                  setConfirmClear(false)
                  setMessage('Claves borradas.')
                }}
              >
                Sí, borrar las claves
              </Button>
            </div>
          </div>
        )}

        <KeyWarning />
      </div>
    </Dialog>
  )
}

function KeyWarning() {
  return (
    <p className="text-xs leading-relaxed text-star-500">
      Las claves se guardan solo en este navegador (IndexedDB). Cualquier extensión o script con
      acceso a esta página podría leerlas: protégelas con una contraseña si compartes el ordenador,
      usa claves con límite de gasto y bórralas cuando no las necesites. Con un modelo local
      (Ollama, LM Studio) no hace falta clave y nada sale de tu ordenador.
    </p>
  )
}

function ConnectionRow({
  conn,
  active,
  onEdit,
}: {
  conn: Connection
  active: boolean
  onEdit: () => void
}) {
  const unlocked = useAiStore((s) => s.unlocked)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const locked = isLocked(conn, unlocked)
  const preset = presetById(conn.preset)

  return (
    <li className="space-y-3 rounded-lg border border-space-700 p-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1">
          <p className="font-medium text-star-50">
            {conn.name}
            {active && (
              <span className="ml-2 rounded bg-nebula-500/20 px-1.5 py-0.5 text-xs text-nebula-300">
                En uso
              </span>
            )}
          </p>
          <p className="text-xs text-star-500">
            {preset.name}
            {conn.models.enrich
              ? ` · resúmenes: ${conn.models.enrich}`
              : ' · sin modelo para resúmenes'}
            {conn.encryptedKey ? ' · clave protegida' : ''}
            {missingKey(conn) ? ' · falta la clave' : ''}
          </p>
        </div>
        {!active && (
          <Button onClick={() => void useAiStore.getState().setActive(conn.id)}>Usar esta</Button>
        )}
        <Button variant="ghost" onClick={onEdit}>
          Editar
        </Button>
        <Button
          variant="ghost"
          onClick={() => setConfirmDelete(true)}
          aria-label={`Eliminar ${conn.name}`}
        >
          Eliminar
        </Button>
      </div>
      {locked && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={async (e) => {
            e.preventDefault()
            try {
              await useAiStore.getState().unlock(conn.id, password)
              setPassword('')
              setError(null)
            } catch {
              setError('Contraseña incorrecta.')
            }
          }}
        >
          <label className="min-w-48 flex-1 space-y-1">
            <span className="text-xs text-star-300">
              Contraseña para usar la clave en esta sesión
            </span>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
            />
          </label>
          <Button type="submit" disabled={!password}>
            Desbloquear
          </Button>
          {error && <p className="w-full text-xs text-red-300">{error}</p>}
        </form>
      )}
      {confirmDelete && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <span className="mr-auto">¿Eliminar esta conexión y su clave?</span>
          <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
            Cancelar
          </Button>
          <Button
            variant="danger"
            onClick={() => void useAiStore.getState().removeConnection(conn.id)}
          >
            Eliminar
          </Button>
        </div>
      )}
    </li>
  )
}

function ConnectionForm({
  draft,
  setDraft,
  onDone,
}: {
  draft: Draft
  setDraft: (d: Draft | null) => void
  onDone: (message: string) => void
}) {
  const saved = useAiStore((s) => s.connections.find((c) => c.id === draft.id))
  const unlocked = useAiStore((s) => s.unlocked)
  const cachedModels = useAiStore((s) => s.models[draft.id])
  const [models, setModels] = useState<Model[]>(cachedModels ?? [])
  const [test, setTest] = useState<Test>({ state: 'idle' })
  const [saving, setSaving] = useState(false)
  const abort = useRef<AbortController | null>(null)
  const preset = presetById(draft.preset)
  const update = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch })

  const keptKey = !draft.apiKey && saved && (saved.apiKey || saved.encryptedKey)
  const keyLocked = keptKey && saved && isLocked(saved, unlocked)
  const needsKeyNow = preset.needsKey === 'yes' && !draft.apiKey && !keptKey
  const urlMissing = !draft.baseUrl.trim()

  const provider = () => {
    if (draft.apiKey || !saved) return createProvider({ ...draft, apiKey: draft.apiKey })
    return providerFor({ ...saved, preset: draft.preset, baseUrl: draft.baseUrl }, unlocked)
  }

  const runTest = async () => {
    const p = provider()
    if (!p) return
    abort.current?.abort()
    const ctrl = new AbortController()
    abort.current = ctrl
    setTest({ state: 'testing' })
    try {
      const res = await testConnection(p, draft.models.enrich, ctrl.signal)
      setModels(res.models)
      useAiStore.getState().setModels(draft.id, res.models)
      setTest({ state: 'ok', count: res.models.length, reply: res.reply })
      // Con un solo modelo (habitual en local) no hay nada que elegir.
      if (res.models.length === 1 && !draft.models.enrich)
        update({ models: { enrich: res.models[0].id, chat: res.models[0].id } })
    } catch (e) {
      if (ctrl.signal.aborted) return
      setTest({
        state: 'error',
        message: e instanceof AIError ? e.message : 'No se ha podido conectar.',
      })
    }
  }

  const save = async () => {
    setSaving(true)
    try {
      await useAiStore.getState().saveConnection(
        {
          id: draft.id,
          name: draft.name.trim() || preset.name,
          preset: draft.preset,
          baseUrl: draft.baseUrl.trim(),
          models: draft.models,
        },
        {
          apiKey: draft.apiKey.trim() || undefined,
          password: draft.protect ? draft.password : undefined,
        },
      )
      onDone(`Conexión «${draft.name.trim() || preset.name}» guardada.`)
    } finally {
      setSaving(false)
    }
  }

  const passwordMissing = draft.protect && !!draft.apiKey && draft.password.length < 8

  return (
    <form
      className="space-y-5 overflow-y-auto p-5 text-sm text-star-300"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      {draft.isNew && (
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-medium text-star-100">1. Proveedor</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {PRESETS.map((p) => (
              <label
                key={p.id}
                className="flex cursor-pointer gap-3 rounded-lg border border-space-700 p-3 has-checked:border-nebula-500 has-checked:bg-nebula-500/10"
              >
                <input
                  type="radio"
                  name="preset"
                  value={p.id}
                  checked={draft.preset === p.id}
                  onChange={() => {
                    setModels([])
                    setTest({ state: 'idle' })
                    setDraft({ ...newDraft(p.id), id: draft.id })
                  }}
                  className="mt-1 accent-nebula-500"
                />
                <span className="text-xs text-star-500">
                  <strong className="block text-sm font-medium text-star-50">
                    {p.name}
                    {p.id === 'openrouter' && ' · recomendado'}
                  </strong>
                  {p.description}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <fieldset className="space-y-4">
        <legend className="mb-2 text-sm font-medium text-star-100">
          {draft.isNew ? '2. Conexión' : 'Conexión'}
        </legend>
        {preset.note && <Notice tone="info">{preset.note}</Notice>}
        <Field label="Nombre">
          <input
            value={draft.name}
            onChange={(e) => update({ name: e.target.value })}
            className={inputClass}
          />
        </Field>
        {preset.editableUrl && (
          <Field
            label="URL base"
            hint="La dirección de la API compatible con OpenAI, normalmente acabada en /v1."
          >
            <input
              type="url"
              value={draft.baseUrl}
              onChange={(e) => update({ baseUrl: e.target.value })}
              placeholder="https://…/v1"
              className={inputClass}
            />
          </Field>
        )}
        {preset.needsKey !== 'no' && (
          <Field
            label={preset.needsKey === 'optional' ? 'Clave de API (opcional)' : 'Clave de API'}
            hint={
              <>
                {keptKey ? 'Déjala vacía para conservar la clave guardada. ' : ''}
                {preset.keyUrl && (
                  <a
                    href={preset.keyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-nebula-300 underline"
                  >
                    ¿Dónde consigo mi clave?
                  </a>
                )}
              </>
            }
          >
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={draft.apiKey}
              onChange={(e) => update({ apiKey: e.target.value })}
              placeholder={keptKey ? '•••••••• (guardada)' : 'Pega aquí tu clave'}
              className={inputClass}
            />
          </Field>
        )}
        {preset.needsKey !== 'no' && draft.apiKey && (
          <div className="space-y-2">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={draft.protect}
                onChange={(e) => update({ protect: e.target.checked })}
                className="accent-nebula-500"
              />
              Proteger la clave con una contraseña
            </label>
            {draft.protect && (
              <Field
                label="Contraseña"
                hint="Mínimo 8 caracteres. No se guarda: te la pediremos cada vez que abras Nebula. Si la olvidas, vuelve a pegar la clave."
              >
                <input
                  type="password"
                  autoComplete="new-password"
                  value={draft.password}
                  onChange={(e) => update({ password: e.target.value })}
                  className={inputClass}
                />
              </Field>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button
            onClick={() => void runTest()}
            disabled={needsKeyNow || urlMissing || !!keyLocked || test.state === 'testing'}
          >
            {test.state === 'testing' ? 'Probando…' : 'Probar conexión'}
          </Button>
          {keyLocked && (
            <span className="text-xs">Desbloquea la clave en la lista para probarla.</span>
          )}
        </div>
        {test.state === 'ok' && (
          <Notice tone="ok">
            Conexión correcta: {test.count}{' '}
            {test.count === 1 ? 'modelo disponible' : 'modelos disponibles'}.
            {test.reply !== undefined &&
              ` El modelo de resúmenes responde («${test.reply || '…'}»).`}
          </Notice>
        )}
        {test.state === 'error' && <Notice tone="error">{test.message}</Notice>}
      </fieldset>

      {models.length > 0 && (
        <fieldset className="space-y-4">
          <legend className="mb-2 text-sm font-medium text-star-100">
            {draft.isNew ? '3. Modelos' : 'Modelos'}
          </legend>
          <ModelPicker
            label="Resúmenes, etiquetas y enlaces"
            hint="Se usa en lotes de cientos de notas: basta un modelo barato o local."
            models={models}
            value={draft.models.enrich}
            onChange={(id) => update({ models: { ...draft.models, enrich: id || undefined } })}
          />
          <ModelPicker
            label="Pregúntale a tu memoria (chat)"
            hint="Para responder preguntas sobre tus notas conviene uno más capaz."
            models={models}
            value={draft.models.chat}
            onChange={(id) => update({ models: { ...draft.models, chat: id || undefined } })}
          />
          {preset.id === 'openrouter' && (
            <p className="text-xs text-star-500">
              Los modelos gratis de OpenRouter tienen límites de peticiones muy bajos: para lotes
              grandes es mejor uno de pago barato.
            </p>
          )}
        </fieldset>
      )}

      <KeyWarning />

      <div className="flex justify-end gap-2 border-t border-space-700/70 pt-4">
        <Button variant="ghost" onClick={() => setDraft(null)}>
          Volver
        </Button>
        <Button type="submit" variant="primary" disabled={saving || urlMissing || passwordMissing}>
          Guardar conexión
        </Button>
      </div>
    </form>
  )
}
