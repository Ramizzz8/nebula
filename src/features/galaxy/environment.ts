/** Lo que necesita saber la escena 3D del navegador y del dispositivo. */

let webglCache: boolean | undefined

/** ¿Hay WebGL? (sin él, la app usa la lista; jsdom, por ejemplo, no tiene). */
export function supportsWebGL(): boolean {
  if (webglCache !== undefined) return webglCache
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl')
    webglCache = !!gl
    // El navegador limita los contextos WebGL abiertos: este solo era para probar.
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch {
    webglCache = false
  }
  return webglCache
}

let softwareCache: boolean | undefined

/**
 * ¿WebGL va por software (sin tarjeta gráfica: SwiftShader, llvmpipe…)? Pasa
 * con la aceleración por hardware desactivada o en máquinas virtuales; ahí
 * miles de partículas van a tirones.
 */
export function isSoftwareRenderer(): boolean {
  if (softwareCache !== undefined) return softwareCache
  softwareCache = false
  try {
    const gl = document.createElement('canvas').getContext('webgl')
    const info = gl?.getExtension('WEBGL_debug_renderer_info')
    const renderer = info ? String(gl!.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''
    softwareCache = /swiftshader|llvmpipe|software|basic render/i.test(renderer)
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch {
    // sin información: se asume hardware
  }
  return softwareCache
}

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Equipos modestos o táctiles: menos partículas y menos resolución. Es una
 * heurística barata (sin librerías de detección de GPU).
 */
export function isLowPower(): boolean {
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
  const cores = typeof navigator !== 'undefined' ? (navigator.hardwareConcurrency ?? 4) : 4
  // Un portátil normal de 4 núcleos mueve de sobra ~60.000 partículas.
  return coarse || cores <= 2 || isSoftwareRenderer()
}

/** Colores del tema leídos de las variables CSS (una sola fuente de verdad). */
export function themeColor(name: string, fallback: string): string {
  if (typeof document === 'undefined') return fallback
  const v = getComputedStyle(document.documentElement).getPropertyValue(`--color-${name}`).trim()
  return v || fallback
}

export const CONSTELLATION_FALLBACK = [
  '#a98aff',
  '#5ee0ff',
  '#ffb86b',
  '#ff7eb6',
  '#7ef0b0',
  '#f4e46a',
  '#9fb4ff',
]

export function constellationColors(): string[] {
  return CONSTELLATION_FALLBACK.map((c, i) => themeColor(`const-${i}`, c))
}
