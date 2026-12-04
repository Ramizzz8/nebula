/**
 * Errores de IA con un mensaje claro en español. Nunca contienen la clave: el
 * texto que viene del proveedor pasa por `redact` antes de guardarse.
 */
export type AIErrorKind =
  | 'auth'
  | 'credits'
  | 'forbidden'
  | 'rate-limit'
  | 'model'
  | 'bad-request'
  | 'server'
  | 'network'
  | 'aborted'
  | 'bad-response'

export class AIError extends Error {
  readonly kind: AIErrorKind
  /** Cuánto esperar antes de reintentar, si el proveedor lo dice. */
  readonly retryAfterMs?: number
  readonly status?: number

  constructor(
    kind: AIErrorKind,
    message: string,
    opts: { status?: number; retryAfterMs?: number } = {},
  ) {
    super(message)
    this.name = 'AIError'
    this.kind = kind
    this.status = opts.status
    this.retryAfterMs = opts.retryAfterMs
  }

  /** ¿Tiene sentido reintentar? (límite de peticiones, caída temporal, red). */
  get retryable(): boolean {
    return this.kind === 'rate-limit' || this.kind === 'server' || this.kind === 'network'
  }
}

/** Quita cualquier cosa con pinta de clave de un texto que viene de fuera. */
export function redact(text: string, key?: string): string {
  let out = key && key.length > 4 ? text.split(key).join('••••') : text
  out = out.replace(/\b(sk|rk|pk)-[A-Za-z0-9_-]{8,}/g, '••••')
  out = out.replace(/\bAIza[0-9A-Za-z_-]{20,}/g, '••••')
  return out.slice(0, 300)
}

/** Segundos o fecha HTTP de la cabecera Retry-After → milisegundos. */
export function parseRetryAfter(value: string | null | undefined): number | undefined {
  if (!value) return undefined
  const secs = Number(value)
  if (Number.isFinite(secs)) return Math.max(0, secs * 1000)
  const date = Date.parse(value)
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now())
}

/** Error a partir de un código HTTP y el detalle que mande el proveedor. */
export function errorFromStatus(
  status: number,
  detail: string,
  opts: { retryAfterMs?: number; model?: string } = {},
): AIError {
  const extra = detail ? ` Detalle: ${detail}` : ''
  const o = { status, retryAfterMs: opts.retryAfterMs }
  switch (status) {
    case 401:
      return new AIError(
        'auth',
        'La clave no es válida o ha caducado. Revísala o crea una nueva.',
        o,
      )
    case 402:
      return new AIError(
        'credits',
        'No queda saldo en la cuenta del proveedor. Añade crédito y vuelve a intentarlo.',
        o,
      )
    case 403:
      return new AIError(
        'forbidden',
        `El proveedor ha rechazado la petición (permisos o moderación).${extra}`,
        o,
      )
    case 404:
      return new AIError(
        'model',
        opts.model
          ? `El modelo «${opts.model}» no existe o no está disponible con esta clave.`
          : `No se encuentra el servicio en esa dirección. Revisa la URL.${extra}`,
        o,
      )
    case 408:
    case 504:
      return new AIError('server', 'El proveedor ha tardado demasiado en responder.', o)
    case 429:
      return new AIError(
        'rate-limit',
        'Has llegado al límite de peticiones del proveedor. Nebula esperará y reintentará.',
        o,
      )
    case 400:
    case 413:
    case 422:
      return new AIError('bad-request', `El proveedor no acepta la petición.${extra}`, o)
    default:
      if (status >= 500)
        return new AIError(
          'server',
          `El proveedor tiene un problema temporal (error ${status}).`,
          o,
        )
      return new AIError('bad-request', `Error ${status} del proveedor.${extra}`, o)
  }
}

/** Fallo de red: en el navegador, un error de CORS es indistinguible de "no hay nadie". */
export function networkError(baseUrl: string, local: boolean): AIError {
  if (local)
    return new AIError(
      'network',
      `No se puede conectar con ${baseUrl}. Comprueba que el programa está abierto y que permite peticiones desde esta web (CORS).`,
    )
  return new AIError(
    'network',
    'No se puede conectar con el proveedor. Comprueba tu conexión; si sigue fallando, puede que el proveedor no permita llamadas desde el navegador (CORS).',
  )
}

export const abortedError = () => new AIError('aborted', 'Cancelado.')

export function isAbort(e: unknown): boolean {
  return (
    (e instanceof DOMException && e.name === 'AbortError') ||
    (e instanceof AIError && e.kind === 'aborted') ||
    (e instanceof Error && e.name === 'AbortError')
  )
}
