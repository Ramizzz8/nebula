import type { ButtonHTMLAttributes, ReactNode } from 'react'

/** Piezas pequeñas de interfaz compartidas por los diálogos. */

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-nebula-600 font-medium text-white hover:bg-nebula-500',
  secondary: 'border border-space-600 text-star-100 hover:border-nebula-500/60 hover:bg-space-700',
  danger: 'bg-red-500/90 font-medium text-white hover:bg-red-500',
  ghost: 'text-star-300 hover:bg-space-700 hover:text-star-50',
}

export function Button({
  variant = 'secondary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      {...props}
      className={`rounded-lg px-3.5 py-2 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
    />
  )
}

export type Tone = 'ok' | 'warn' | 'error' | 'info'

const TONES: Record<Tone, string> = {
  ok: 'bg-emerald-500/10 text-emerald-200',
  warn: 'bg-amber-500/10 text-amber-200',
  error: 'bg-red-500/10 text-red-200',
  info: 'bg-space-800 text-star-300',
}

export function Notice({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-lg px-3 py-2 text-sm ${TONES[tone]}`}
    >
      {children}
    </div>
  )
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string
  hint?: ReactNode
  children: ReactNode
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-star-100">{label}</span>
      {children}
      {hint && <span className="block text-xs text-star-500">{hint}</span>}
    </label>
  )
}

export const inputClass =
  'w-full rounded-lg border border-space-600 bg-space-950/60 px-3 py-2 text-sm text-star-50 placeholder:text-star-500 focus:border-nebula-500 focus:outline-none'
