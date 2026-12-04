import { Color } from 'three'
import { armPoint, gaussian, rng } from './layout'

/** Atributos listos para un BufferGeometry de puntos. */
export type ParticleBuffers = {
  position: Float32Array
  color: Float32Array
  size: Float32Array
  seed: Float32Array
  /** Solo en el logo: de dónde parte cada partícula antes de formarlo. */
  start?: Float32Array
}

function alloc(count: number, withStart = false): ParticleBuffers {
  return {
    position: new Float32Array(count * 3),
    color: new Float32Array(count * 3),
    size: new Float32Array(count),
    seed: new Float32Array(count),
    start: withStart ? new Float32Array(count * 3) : undefined,
  }
}

const rgb = (hex: string) => new Color(hex)

/**
 * El logo de Nebula (núcleo brillante con un anillo inclinado) hecho de
 * partículas, en 3D: el anillo rodea de verdad al núcleo y gira con él.
 * Proporciones tomadas del SVG del logo (anillo ~ 14/15 del radio).
 */
export function buildLogo(
  count: number,
  colors: { core: string; mid: string; deep: string; ring: string },
): ParticleBuffers {
  const random = rng(7)
  const b = alloc(count, true)
  const core = rgb(colors.core)
  const mid = rgb(colors.mid)
  const deep = rgb(colors.deep)
  const ring = rgb(colors.ring)
  const tmp = new Color()
  const nCore = Math.floor(count * 0.55)
  const nHalo = Math.floor(count * 0.15)

  for (let i = 0; i < count; i++) {
    let x: number
    let y: number
    let z: number
    let size: number
    if (i < nCore + nHalo) {
      // Núcleo denso (y un halo más ralo): esfera gaussiana.
      const halo = i >= nCore
      const sigma = halo ? 1.35 : 0.78
      const v = [gaussian(random), gaussian(random), gaussian(random)]
      const len = Math.hypot(v[0], v[1], v[2]) || 1
      const r = Math.min(Math.abs(gaussian(random)) * sigma, halo ? 2.7 : 2)
      ;[x, y, z] = v.map((c) => (c / len) * r) as [number, number, number]
      const t = Math.min(r / 2, 1)
      tmp
        .copy(core)
        .lerp(mid, Math.min(t * 1.6, 1))
        .lerp(deep, Math.max(t * 1.4 - 0.4, 0))
      // Cada partícula del centro brilla menos: sumadas no queman a blanco puro.
      tmp.multiplyScalar(0.75 + 0.25 * t)
      size = halo ? 0.9 + random() * 0.8 : 1 + random() * 1.4
    } else {
      // Anillo en el plano XZ; la inclinación la da el objeto que lo contiene.
      const a = random() * Math.PI * 2
      const r = 2.85 + gaussian(random) * 0.07
      x = Math.cos(a) * r
      y = gaussian(random) * 0.035
      z = Math.sin(a) * r
      tmp.copy(ring).lerp(core, random() * 0.25)
      size = 0.9 + random() * 0.9
    }
    b.position.set([x, y, z], i * 3)
    // Punto de partida: polvo disperso alrededor.
    const s = [gaussian(random), gaussian(random), gaussian(random)]
    b.start!.set([s[0] * 9, s[1] * 6, s[2] * 6 - 2], i * 3)
    b.color.set([tmp.r, tmp.g, tmp.b], i * 3)
    b.size[i] = size
    b.seed[i] = random()
  }
  return b
}

/** Polvo de la galaxia: brazos espirales con el color de cada constelación. */
export function buildDust(armAngles: number[], colors: string[], count: number): ParticleBuffers {
  const random = rng(11)
  const b = alloc(count)
  const palette = colors.map(rgb)
  const bulge = rgb('#fff1d6')
  const tmp = new Color()
  const nBulge = Math.floor(count * 0.12)
  for (let i = 0; i < count; i++) {
    let p: [number, number, number]
    if (i < nBulge) {
      p = [gaussian(random) * 2.2, gaussian(random) * 1.1, gaussian(random) * 2.2]
      tmp.copy(bulge)
    } else {
      const arm = Math.floor(random() * armAngles.length)
      const age = Math.pow(random(), 0.9)
      p = armPoint(armAngles[arm], age, random, 1.7)
      // Hacia dentro, más blanco y cálido; hacia fuera, el color del brazo.
      tmp.copy(bulge).lerp(palette[arm % palette.length], Math.min(age * 1.8, 1))
    }
    b.position.set(p, i * 3)
    b.color.set([tmp.r, tmp.g, tmp.b], i * 3)
    b.size[i] = 0.6 + random() * 1.2
    b.seed[i] = random()
  }
  return b
}

/** Estrellas de fondo grandes y desenfocadas (efecto bokeh), lejos de la escena. */
export function buildBokeh(count: number): ParticleBuffers {
  const random = rng(3)
  const b = alloc(count)
  const tints = ['#ffffff', '#e3e6fb', '#c9b2ff', '#5ee0ff'].map(rgb)
  for (let i = 0; i < count; i++) {
    // Cáscara esférica: rodea a la cámara gire hacia donde gire.
    const u = random() * 2 - 1
    const a = random() * Math.PI * 2
    const r = 90 + random() * 110
    const s = Math.sqrt(1 - u * u)
    b.position.set([Math.cos(a) * s * r, u * r * 0.7, Math.sin(a) * s * r], i * 3)
    const c = tints[Math.floor(random() * tints.length)]
    b.color.set([c.r, c.g, c.b], i * 3)
    // Pocas grandes, muchas pequeñas.
    b.size[i] = 1 + Math.pow(random(), 4) * 7
    b.seed[i] = random()
  }
  return b
}
