import { Suspense, lazy, useState } from 'react'
import { useUiStore } from '../../stores/uiStore'
import { isLowPower, prefersReducedMotion, supportsWebGL } from './environment'
import { SceneBoundary } from './GalaxyView'

const GalaxyScene = lazy(() => import('./GalaxyScene'))

/** Logo de respaldo (sin WebGL): el mismo degradado de antes, en CSS. */
function StaticLogo() {
  return (
    <div className="mx-auto mb-6 size-24 rounded-full bg-[radial-gradient(circle,var(--color-star-50)_0%,var(--color-nebula-400)_25%,color-mix(in_oklab,var(--color-nebula-600)_40%,transparent)_55%,transparent_72%)] blur-[1px]" />
  )
}

/**
 * Bienvenida: el logo de Nebula se forma con miles de partículas que llegan
 * dispersas y se apartan al pasar el ratón. El texto va debajo, fuera del
 * logo, para que se lea siempre bien.
 */
export function Welcome() {
  const openImport = useUiStore((s) => s.openImport)
  const openVault = useUiStore((s) => s.openVault)
  const [webgl, setWebgl] = useState(supportsWebGL)
  const [reducedMotion] = useState(prefersReducedMotion)
  const [lowPower] = useState(isLowPower)

  return (
    <div className="absolute inset-0 overflow-y-auto">
      {webgl && (
        <div className="absolute inset-0" aria-hidden>
          <SceneBoundary onError={() => setWebgl(false)}>
            <Suspense fallback={null}>
              <GalaxyScene
                mode="logo"
                colors={[]}
                selectedId={null}
                focus={null}
                reducedMotion={reducedMotion}
                lowPower={lowPower}
                onContextLost={() => setWebgl(false)}
              />
            </Suspense>
          </SceneBoundary>
        </div>
      )}
      <div
        className={`relative mx-auto flex min-h-full max-w-md flex-col items-center px-6 pb-10 text-center ${webgl ? 'justify-end pt-[52vh]' : 'justify-center'}`}
      >
        {!webgl && <StaticLogo />}
        <h1 className="text-4xl font-semibold tracking-tight text-star-50">Nebula</h1>
        <p className="mt-3 text-star-300">
          Tu segunda memoria: importa tus conversaciones con IA y explóralas como una galaxia.
        </p>
        <p className="mt-1 text-sm text-star-500">Todo se queda en tu ordenador.</p>
        <button
          type="button"
          onClick={openImport}
          className="mt-8 rounded-lg bg-nebula-500 px-5 py-2.5 text-sm font-medium text-white shadow-[0_0_24px_-4px_var(--color-nebula-500)] transition-colors hover:bg-nebula-400"
        >
          Importar conversaciones
        </button>
        <button
          type="button"
          onClick={openVault}
          className="mt-3 block w-full text-sm text-star-300 hover:text-nebula-300"
        >
          o abrir un vault de Obsidian
        </button>
      </div>
    </div>
  )
}
