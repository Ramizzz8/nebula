import { useId, useMemo, useState } from 'react'
import { inputClass } from '../../components/ui'
import { normalize } from '../search/searchIndex'
import { formatPricing, modelLabel } from './format'
import type { Model } from './types'

/**
 * Selector de modelo con filtro: OpenRouter ofrece cientos y un <select>
 * solo sería inmanejable. La lista viene del proveedor, nunca es fija.
 */
export function ModelPicker({
  label,
  hint,
  models,
  value,
  onChange,
}: {
  label: string
  hint: string
  models: Model[]
  value?: string
  onChange: (id: string) => void
}) {
  const id = useId()
  const [filter, setFilter] = useState('')
  const filtered = useMemo(() => {
    const q = normalize(filter.trim())
    const list = q ? models.filter((m) => normalize(`${m.name} ${m.id}`).includes(q)) : models
    // El elegido siempre aparece, aunque no pase el filtro.
    const chosen = models.find((m) => m.id === value)
    return chosen && !list.includes(chosen) ? [chosen, ...list] : list
  }, [models, filter, value])
  const selected = models.find((m) => m.id === value)

  return (
    <fieldset className="space-y-1.5">
      <legend className="text-sm font-medium text-star-100">{label}</legend>
      <p className="text-xs text-star-500">{hint}</p>
      {models.length > 12 && (
        <input
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder={`Filtrar ${models.length} modelos…`}
          aria-label={`Filtrar modelos para: ${label}`}
          className={inputClass}
        />
      )}
      <select
        id={id}
        aria-label={label}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
      >
        <option value="">— Elige un modelo —</option>
        {filtered.slice(0, 400).map((m) => (
          <option key={m.id} value={m.id}>
            {modelLabel(m)}
          </option>
        ))}
      </select>
      {selected?.pricing && (
        <p className="text-xs text-star-500">{formatPricing(selected.pricing)}</p>
      )}
    </fieldset>
  )
}
