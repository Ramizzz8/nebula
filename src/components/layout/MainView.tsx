/**
 * Vista principal. De momento, estado vacío; en la Fase 5 aquí vive la galaxia
 * y en la Fase 6 el panel de inicio se superpone a ella.
 */
export function MainView() {
  return (
    <main className="relative flex min-w-0 flex-1 items-center justify-center overflow-hidden starfield p-6">
      <div className="max-w-md text-center">
        <div className="mx-auto mb-6 size-24 rounded-full bg-[radial-gradient(circle,var(--color-star-50)_0%,var(--color-nebula-400)_25%,color-mix(in_oklab,var(--color-nebula-600)_40%,transparent)_55%,transparent_72%)] blur-[1px]" />
        <h1 className="text-3xl font-semibold tracking-tight text-star-50">Nebula</h1>
        <p className="mt-3 text-star-300">
          Tu segunda memoria: importa tus conversaciones con IA y explóralas como una galaxia.
        </p>
        <p className="mt-1 text-sm text-star-500">Todo se queda en tu ordenador.</p>
        <button
          type="button"
          disabled
          title="Llega en la Fase 1"
          className="mt-8 rounded-lg bg-nebula-500 px-5 py-2.5 text-sm font-medium text-white shadow-[0_0_24px_-4px_var(--color-nebula-500)] transition-colors hover:bg-nebula-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Importar conversaciones
        </button>
      </div>
    </main>
  )
}
