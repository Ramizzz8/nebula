import { stableHash } from '../../lib/hash'
import type { Note } from '../../types/note'

/**
 * Disposición de la galaxia (lógica pura, sin Three.js):
 *
 * - Cada **constelación** (Claude, ChatGPT, proyectos, memoria, carpetas de
 *   un vault…) es un brazo de una galaxia espiral, con su color.
 * - Dentro del brazo, la distancia al núcleo es la antigüedad: lo reciente
 *   arde cerca del centro y lo antiguo se aleja hacia el borde.
 * - El tamaño de la estrella crece con sus conexiones.
 * - Todo es determinista (azar con semilla = id de la nota): la misma nota
 *   cae siempre en el mismo sitio y la galaxia no "salta" al recargar.
 */

export const GALAXY_RADIUS = 30
const CORE_RADIUS = 3.2
const TWIST = 0.16 // radianes de giro del brazo por unidad de radio
const MAX_ARMS = 7

export type Constellation = {
  key: string
  label: string
  /** Índice en la paleta. */
  colorIndex: number
  count: number
  /** Ángulo base del brazo. */
  angle: number
  /** Punto del brazo donde se coloca la etiqueta. */
  anchor: [number, number, number]
}

export type Star = {
  id: string
  title: string
  constellation: number
  position: [number, number, number]
  size: number
  /** 0..1, para el parpadeo. */
  seed: number
}

export type GalaxyLayout = {
  constellations: Constellation[]
  stars: Star[]
  /** Pares de índices de `stars`. */
  links: [number, number][]
}

/** PRNG pequeño y rápido (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Normal aproximada (Box-Muller) con media 0 y desviación 1. */
export function gaussian(random: () => number) {
  const u = Math.max(random(), 1e-9)
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random())
}

const seedOf = (id: string) => parseInt(stableHash(id).slice(0, 8), 36) >>> 0

/** A qué constelación pertenece una nota. */
export function constellationOf(note: Note): { key: string; label: string } {
  if (note.source === 'vault') {
    const folder = note.group || 'Vault'
    return { key: `vault:${folder}`, label: folder }
  }
  if (note.kind === 'project' || note.kind === 'document')
    return { key: 'projects', label: 'Proyectos' }
  if (note.kind === 'memory') return { key: 'memory', label: 'Memoria' }
  if (note.source === 'chatgpt') return { key: 'chatgpt', label: 'Conversaciones con ChatGPT' }
  if (note.source === 'claude') return { key: 'claude', label: 'Conversaciones con Claude' }
  return { key: 'notes', label: 'Notas' }
}

/**
 * Punto de un brazo. `age` 0 = junto al núcleo, 1 = borde. `spread` controla
 * cuánto se dispersa (las estrellas, poco; el polvo, más).
 */
export function armPoint(
  armAngle: number,
  age: number,
  random: () => number,
  spread = 1,
): [number, number, number] {
  const r = CORE_RADIUS + Math.pow(age, 0.85) * (GALAXY_RADIUS - CORE_RADIUS)
  const radial = r + gaussian(random) * 1.1 * spread
  // El brazo es más ancho hacia fuera, como en las galaxias reales.
  const theta = armAngle + r * TWIST + gaussian(random) * (0.12 + 0.1 * age) * spread
  const thickness = (0.35 + 1.1 * (1 - r / GALAXY_RADIUS)) * spread
  return [Math.cos(theta) * radial, gaussian(random) * thickness, Math.sin(theta) * radial]
}

export function computeGalaxy(notes: Note[]): GalaxyLayout {
  // 1. Constelaciones, de mayor a menor; las que no caben se agrupan.
  const groups = new Map<string, { label: string; notes: Note[] }>()
  for (const n of notes) {
    const c = constellationOf(n)
    const g = groups.get(c.key)
    if (g) g.notes.push(n)
    else groups.set(c.key, { label: c.label, notes: [n] })
  }
  // Empates por clave: el orden de entrada no debe mover los brazos.
  let entries = [...groups].toSorted(
    (a, b) => b[1].notes.length - a[1].notes.length || a[0].localeCompare(b[0]),
  )
  if (entries.length > MAX_ARMS) {
    const rest = entries.slice(MAX_ARMS - 1).flatMap(([, g]) => g.notes)
    entries = [...entries.slice(0, MAX_ARMS - 1), ['other', { label: 'Otras notas', notes: rest }]]
  }

  const arms = Math.max(entries.length, 2)
  const constellations: Constellation[] = []
  const stars: Star[] = []
  const indexOf = new Map<string, number>()

  entries.forEach(([key, group], c) => {
    const angle = (c / arms) * Math.PI * 2
    // De más reciente a más antigua: la reciente, cerca del núcleo.
    const ordered = group.notes.toSorted(
      (a, b) => b.created.localeCompare(a.created) || a.id.localeCompare(b.id),
    )
    ordered.forEach((note, i) => {
      const random = rng(seedOf(note.id))
      const age = ordered.length === 1 ? 0.4 : i / (ordered.length - 1)
      indexOf.set(note.id, stars.length)
      stars.push({
        id: note.id,
        title: note.title,
        constellation: c,
        position: armPoint(angle, age, random, 0.9),
        size: 0,
        seed: random(),
      })
    })
    constellations.push({
      key,
      label: group.label,
      colorIndex: c,
      count: group.notes.length,
      angle,
      anchor: armPoint(angle, 0.62, () => 0.5, 0),
    })
  })

  // 2. Enlaces y tamaño según el número de conexiones (entrantes + salientes).
  const degree = Array.from({ length: stars.length }, () => 0)
  const links: [number, number][] = []
  const seen = new Set<string>()
  for (const n of notes) {
    const a = indexOf.get(n.id)
    if (a === undefined) continue
    for (const target of n.links) {
      const b = indexOf.get(target)
      if (b === undefined || a === b) continue
      const key = a < b ? `${a}-${b}` : `${b}-${a}`
      if (seen.has(key)) continue
      seen.add(key)
      links.push([a, b])
      degree[a]++
      degree[b]++
    }
  }
  const kindBonus: Partial<Record<Note['kind'], number>> = { project: 1.8, memory: 0.6 }
  const byId = new Map(notes.map((n) => [n.id, n]))
  stars.forEach((s, i) => {
    const note = byId.get(s.id)!
    s.size = 1.4 + Math.log2(1 + degree[i]) * 0.7 + (kindBonus[note.kind] ?? 0)
  })

  return { constellations, stars, links }
}
