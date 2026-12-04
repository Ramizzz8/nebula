import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  type Group,
  type PerspectiveCamera,
  LineBasicMaterial,
  type Points,
  ShaderMaterial,
  Vector3,
} from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { themeColor } from './environment'
import { GALAXY_RADIUS, type GalaxyLayout } from './layout'
import { buildBokeh, buildDust, buildLogo, type ParticleBuffers } from './particles'
import {
  coreFragment,
  coreVertex,
  dustVertex,
  logoVertex,
  softFragment,
  starFragment,
  starVertex,
} from './shaders'

export type FocusRequest =
  { kind: 'constellation'; index: number; nonce: number } | { kind: 'reset'; nonce: number }

export type SceneProps = {
  mode: 'logo' | 'galaxy'
  layout?: GalaxyLayout
  colors: string[]
  selectedId: string | null
  focus: FocusRequest | null
  reducedMotion: boolean
  lowPower: boolean
  onSelect?: (id: string) => void
  onHover?: (index: number | null, clientX: number, clientY: number) => void
  /** Etiquetas HTML de las constelaciones que la escena coloca en pantalla. */
  labels?: RefObject<(HTMLElement | null)[]>
  onContextLost?: () => void
}

const GALAXY_CAMERA = new Vector3(0, 26, 44)
const OVERVIEW_DIR = new Vector3(0, 0.55, 0.835).normalize()

/** Posición de cámara desde la que cabe toda la galaxia, según la forma de la pantalla. */
function overviewPosition(camera: { aspect?: number; fov?: number }): Vector3 {
  const fov = ((camera.fov ?? 50) * Math.PI) / 180
  const aspect = camera.aspect ?? 1
  const distance = (GALAXY_RADIUS + 2) / (Math.tan(fov / 2) * Math.min(aspect, 1.15))
  return OVERVIEW_DIR.clone().multiplyScalar(Math.min(distance, 140))
}

function geometryFrom(b: ParticleBuffers): BufferGeometry {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(b.position, 3))
  g.setAttribute('aColor', new BufferAttribute(b.color, 3))
  g.setAttribute('aSize', new BufferAttribute(b.size, 1))
  g.setAttribute('aSeed', new BufferAttribute(b.seed, 1))
  if (b.start) g.setAttribute('aStart', new BufferAttribute(b.start, 3))
  return g
}

function additive(
  vertexShader: string,
  fragmentShader: string,
  uniforms: ShaderMaterial['uniforms'],
) {
  return new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  })
}

/** Libera la memoria de la GPU al desmontar. */
function useDispose(...items: { dispose: () => void }[]) {
  // oxlint-disable-next-line react/exhaustive-deps -- lista de objetos a liberar
  useEffect(() => () => items.forEach((i) => i.dispose()), items)
}

/**
 * Puntero en coordenadas normalizadas del canvas (-1..1), leído de `window`:
 * en la bienvenida el texto está encima del canvas y se quedaría los eventos.
 */
function useWindowPointer() {
  const gl = useThree((s) => s.gl)
  const pointer = useRef({ x: 0, y: 0, movedAt: -Infinity })
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      const r = gl.domElement.getBoundingClientRect()
      pointer.current.x = ((e.clientX - r.left) / r.width) * 2 - 1
      pointer.current.y = -((e.clientY - r.top) / r.height) * 2 + 1
      pointer.current.movedAt = performance.now()
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => window.removeEventListener('pointermove', onMove)
  }, [gl])
  return pointer
}

// ─── Fondo: estrellas desenfocadas con paralaje según el puntero ───────────

function Bokeh({ count, reducedMotion }: { count: number; reducedMotion: boolean }) {
  const group = useRef<Group>(null)
  const { geometry, material } = useMemo(() => {
    const mat = additive(dustVertex, softFragment, {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uScale: { value: 900 },
      uAlpha: { value: 0.55 },
    })
    return { geometry: geometryFrom(buildBokeh(count)), material: mat }
  }, [count])
  useDispose(geometry, material)
  const gl = useThree((s) => s.gl)
  const pointer = useWindowPointer()

  useFrame((_, dt) => {
    material.uniforms.uPixelRatio.value = gl.getPixelRatio()
    if (reducedMotion || !group.current) return
    material.uniforms.uTime.value += dt
    // Paralaje suave: el fondo se inclina un poco hacia el puntero.
    const k = 1 - Math.exp(-dt * 2)
    const { x, y } = pointer.current
    group.current.rotation.y += (x * 0.06 - group.current.rotation.y) * k
    group.current.rotation.x += (-y * 0.04 - group.current.rotation.x) * k
  })

  return (
    <group ref={group}>
      <points geometry={geometry} material={material} frustumCulled={false} />
    </group>
  )
}

// ─── Logo de partículas ─────────────────────────────────────────────────────

function LogoParticles({
  count,
  reducedMotion,
  interactive,
}: {
  count: number
  reducedMotion: boolean
  interactive: boolean
}) {
  const holder = useRef<Group>(null)
  const spin = useRef<Group>(null)
  const { geometry, material } = useMemo(() => {
    const buffers = buildLogo(count, {
      core: themeColor('star-50', '#f4f5ff'),
      mid: themeColor('nebula-300', '#c9b2ff'),
      deep: themeColor('nebula-600', '#6d45e6'),
      ring: themeColor('cyan-glow', '#5ee0ff'),
    })
    const mat = additive(logoVertex, softFragment, {
      uProgress: { value: reducedMotion ? 1 : 0 },
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uPointer: { value: new Vector3(999, 999, 0) },
      uPointerStrength: { value: 0 },
    })
    return { geometry: geometryFrom(buffers), material: mat }
  }, [count, reducedMotion])
  useDispose(geometry, material)

  const gl = useThree((s) => s.gl)
  const viewport = useThree((s) => s.viewport)
  const ray = useMemo(() => ({ v: new Vector3(), dir: new Vector3() }), [])
  const pointer = useWindowPointer()

  useFrame((state, dt) => {
    const u = material.uniforms
    u.uPixelRatio.value = gl.getPixelRatio()
    // El logo queda en el tercio superior, encima del texto de bienvenida.
    if (holder.current) holder.current.position.y = Math.min(viewport.height * 0.17, 2.6)
    if (reducedMotion) return
    u.uTime.value += dt
    u.uProgress.value = Math.min(u.uProgress.value + dt / 2.8, 1)
    if (spin.current) spin.current.rotation.y += dt * 0.18

    if (!interactive) return
    // Punto del puntero sobre el plano del logo (z = 0).
    const { camera } = state
    const p = pointer.current
    ray.v.set(p.x, p.y, 0.5).unproject(camera)
    ray.dir.copy(ray.v).sub(camera.position).normalize()
    const t = -camera.position.z / ray.dir.z
    u.uPointer.value.copy(camera.position).addScaledVector(ray.dir, t)
    // La repulsión se apaga si el puntero se queda quieto un rato.
    const active = performance.now() - p.movedAt < 1500 ? 1 : 0
    u.uPointerStrength.value += (active - u.uPointerStrength.value) * (1 - Math.exp(-dt * 4))
  })

  return (
    <group ref={holder}>
      {/* Inclinación del anillo como en el logo (-25°) y un poco hacia la cámara. */}
      <group rotation={[0.3, 0, (-25 * Math.PI) / 180]}>
        <group ref={spin}>
          <points geometry={geometry} material={material} frustumCulled={false} />
        </group>
      </group>
    </group>
  )
}

// ─── Galaxia ────────────────────────────────────────────────────────────────

function Dust({
  layout,
  colors,
  count,
}: {
  layout: GalaxyLayout
  colors: string[]
  count: number
}) {
  const { geometry, material } = useMemo(() => {
    const angles = layout.constellations.length
      ? layout.constellations.map((c) => c.angle)
      : [0, Math.PI]
    const mat = additive(dustVertex, softFragment, {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uScale: { value: 190 },
      uAlpha: { value: 0.6 },
    })
    return { geometry: geometryFrom(buildDust(angles, colors, count)), material: mat }
  }, [layout.constellations, colors, count])
  useDispose(geometry, material)
  const gl = useThree((s) => s.gl)
  useFrame((_, dt) => {
    material.uniforms.uPixelRatio.value = gl.getPixelRatio()
    material.uniforms.uTime.value += dt
  })
  return <points geometry={geometry} material={material} frustumCulled={false} />
}

function Core() {
  const mesh = useRef<Group>(null)
  const material = useMemo(
    () =>
      additive(coreVertex, coreFragment, {
        uTime: { value: 0 },
        uInner: { value: new Color('#fff4e0') },
        uOuter: { value: new Color(themeColor('nebula-500', '#8b63ff')) },
      }),
    [],
  )
  useDispose(material)
  useFrame((state, dt) => {
    material.uniforms.uTime.value += dt
    // Siempre de cara a la cámara.
    mesh.current?.quaternion.copy(state.camera.quaternion)
  })
  return (
    <group ref={mesh}>
      <mesh material={material}>
        <planeGeometry args={[7, 7]} />
      </mesh>
    </group>
  )
}

function Stars({
  layout,
  colors,
  selectedIndex,
  reducedMotion,
  onSelect,
  onHover,
}: {
  layout: GalaxyLayout
  colors: string[]
  selectedIndex: number
  reducedMotion: boolean
  onSelect?: (id: string) => void
  onHover?: SceneProps['onHover']
}) {
  const points = useRef<Points>(null)
  const hover = useRef(-1)
  const { geometry, material } = useMemo(() => {
    const n = layout.stars.length
    const position = new Float32Array(n * 3)
    const color = new Float32Array(n * 3)
    const size = new Float32Array(n)
    const seed = new Float32Array(n)
    const index = new Float32Array(n)
    const palette = colors.map((c) => new Color(c))
    layout.stars.forEach((s, i) => {
      position.set(s.position, i * 3)
      const c = palette[layout.constellations[s.constellation].colorIndex % palette.length]
      color.set([c.r, c.g, c.b], i * 3)
      size[i] = s.size
      seed[i] = s.seed
      index[i] = i
    })
    const geo = geometryFrom({ position, color, size, seed })
    geo.setAttribute('aIndex', new BufferAttribute(index, 1))
    const mat = additive(starVertex, starFragment, {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uHover: { value: -1 },
      uSelected: { value: -1 },
      uFocus: { value: 0 },
    })
    return { geometry: geo, material: mat }
  }, [layout, colors])
  useDispose(geometry, material)

  const gl = useThree((s) => s.gl)
  const raycaster = useThree((s) => s.raycaster)
  const controls = useThree((s) => s.controls) as OrbitControls | null

  useFrame((state, dt) => {
    const u = material.uniforms
    u.uPixelRatio.value = gl.getPixelRatio()
    u.uSelected.value = selectedIndex
    u.uHover.value = hover.current
    u.uFocus.value += ((selectedIndex >= 0 ? 1 : 0) - u.uFocus.value) * (1 - Math.exp(-dt * 3))
    if (!reducedMotion) u.uTime.value += dt
    // Tolerancia del clic proporcional a la distancia: igual de fácil cerca y lejos.
    const dist = controls ? state.camera.position.distanceTo(controls.target) : 40
    if (raycaster.params.Points) raycaster.params.Points.threshold = Math.max(0.25, dist * 0.013)
  })

  /** De todos los puntos que toca el rayo, el más cercano al rayo. */
  const pick = (e: ThreeEvent<PointerEvent | MouseEvent>) => {
    let best: number | undefined
    let bestDist = Infinity
    for (const hit of e.intersections) {
      if (hit.object !== points.current || hit.index === undefined) continue
      const d = hit.distanceToRay ?? 0
      if (d < bestDist) {
        bestDist = d
        best = hit.index
      }
    }
    return best
  }

  return (
    <points
      ref={points}
      geometry={geometry}
      material={material}
      frustumCulled={false}
      onPointerMove={(e) => {
        const i = pick(e) ?? -1
        if (i !== hover.current) {
          hover.current = i
          document.body.style.cursor = i >= 0 ? 'pointer' : ''
        }
        onHover?.(i >= 0 ? i : null, e.nativeEvent.clientX, e.nativeEvent.clientY)
      }}
      onPointerOut={(e) => {
        hover.current = -1
        document.body.style.cursor = ''
        onHover?.(null, e.nativeEvent.clientX, e.nativeEvent.clientY)
      }}
      onClick={(e) => {
        // Un arrastre para girar no cuenta como clic.
        if (e.delta > 5) return
        const i = pick(e)
        if (i !== undefined) onSelect?.(layout.stars[i].id)
      }}
    />
  )
}

function Links({ layout, selectedIndex }: { layout: GalaxyLayout; selectedIndex: number }) {
  const { all, active, allMat, activeMat } = useMemo(() => {
    const lines = (pairs: [number, number][]) => {
      const pos = new Float32Array(pairs.length * 6)
      pairs.forEach(([a, b], i) => {
        pos.set(layout.stars[a].position, i * 6)
        pos.set(layout.stars[b].position, i * 6 + 3)
      })
      const g = new BufferGeometry()
      g.setAttribute('position', new BufferAttribute(pos, 3))
      return g
    }
    const mat = (opacity: number) =>
      new LineBasicMaterial({
        color: themeColor('nebula-300', '#c9b2ff'),
        transparent: true,
        opacity,
        depthWrite: false,
        blending: AdditiveBlending,
      })
    const mine = layout.links.filter(([a, b]) => a === selectedIndex || b === selectedIndex)
    return {
      all: lines(layout.links),
      active: lines(mine),
      allMat: mat(0.05),
      activeMat: mat(0.7),
    }
  }, [layout, selectedIndex])
  useDispose(all, active, allMat, activeMat)
  return (
    <>
      <lineSegments geometry={all} material={allMat} frustumCulled={false} />
      <lineSegments geometry={active} material={activeMat} frustumCulled={false} />
    </>
  )
}

/** Controles de órbita, giro automático y vuelos de cámara. */
function CameraRig({
  layout,
  selectedIndex,
  focus,
  reducedMotion,
}: {
  layout: GalaxyLayout
  selectedIndex: number
  focus: FocusRequest | null
  reducedMotion: boolean
}) {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const set = useThree((s) => s.set)
  const controls = useMemo(() => {
    const c = new OrbitControls(camera, gl.domElement)
    c.enableDamping = true
    c.dampingFactor = 0.08
    c.minDistance = 3
    c.maxDistance = 160
    c.rotateSpeed = 0.6
    c.zoomSpeed = 0.8
    c.autoRotateSpeed = 0.35
    return c
  }, [camera, gl])
  const flight = useRef<{ target: Vector3; distance: number; position?: Vector3 } | null>(null)
  const lastInteraction = useRef(-Infinity)

  useEffect(() => {
    camera.position.copy(overviewPosition(camera as PerspectiveCamera))
    controls.target.set(0, 0, 0)
    set({ controls })
    const onStart = () => {
      flight.current = null
      lastInteraction.current = performance.now()
    }
    controls.addEventListener('start', onStart)
    return () => {
      controls.removeEventListener('start', onStart)
      controls.dispose()
    }
  }, [camera, controls, set])

  // Vuela a la estrella seleccionada (desde la galaxia, la lista o la búsqueda).
  useEffect(() => {
    if (selectedIndex < 0) return
    flight.current = { target: new Vector3(...layout.stars[selectedIndex].position), distance: 14 }
  }, [selectedIndex, layout])

  useEffect(() => {
    if (!focus) return
    if (focus.kind === 'reset') {
      flight.current = {
        target: new Vector3(),
        distance: 0,
        position: overviewPosition(camera as PerspectiveCamera),
      }
    } else {
      const c = layout.constellations[focus.index]
      if (c) flight.current = { target: new Vector3(...c.anchor), distance: 24 }
    }
  }, [focus, layout, camera])

  useFrame((_, dt) => {
    const f = flight.current
    if (f) {
      const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 2.6)
      controls.target.lerp(f.target, k)
      const goal =
        f.position ??
        f.target
          .clone()
          .add(camera.position.clone().sub(controls.target).normalize().multiplyScalar(f.distance))
      camera.position.lerp(goal, k)
      if (camera.position.distanceTo(goal) < 0.05 && controls.target.distanceTo(f.target) < 0.05)
        flight.current = null
    }
    // Gira sola si nadie la toca en 12 s y no hay nota abierta.
    controls.autoRotate =
      !reducedMotion &&
      !f &&
      selectedIndex < 0 &&
      performance.now() - lastInteraction.current > 12_000
    controls.update()
  })
  return null
}

/** Coloca las etiquetas HTML de las constelaciones sobre su brazo. */
function LabelProjector({
  layout,
  labels,
}: {
  layout: GalaxyLayout
  labels: RefObject<(HTMLElement | null)[]>
}) {
  const anchors = useMemo(
    () => layout.constellations.map((c) => new Vector3(...c.anchor)),
    [layout],
  )
  const tmp = useMemo(() => new Vector3(), [])
  const size = useThree((s) => s.size)
  useFrame(({ camera }) => {
    // Las constelaciones vienen de mayor a menor: si dos etiquetas se pisan,
    // se queda la de la más grande.
    const placed: { x: number; y: number; w: number; h: number }[] = []
    anchors.forEach((a, i) => {
      const el = labels.current?.[i]
      if (!el) return
      tmp.copy(a).project(camera)
      const visible = tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1
      // Sin salirse de la pantalla: la etiqueta se pega al borde si hace falta.
      const half = el.offsetWidth / 2 + 8
      const x = Math.min(Math.max(((tmp.x + 1) / 2) * size.width, half), size.width - half)
      const y = Math.min(Math.max(((1 - tmp.y) / 2) * size.height, 24), size.height - 24)
      const d = camera.position.distanceTo(a)
      // Se desvanecen al acercarse mucho (molestarían al leer las estrellas).
      const w = el.offsetWidth
      const h = el.offsetHeight
      const clash = placed.some(
        (p) => Math.abs(p.x - x) < (p.w + w) / 2 + 6 && Math.abs(p.y - y) < (p.h + h) / 2 + 4,
      )
      const opacity = visible && !clash ? Math.min(1, Math.max(0, (d - 8) / 14)) : 0
      if (opacity > 0) placed.push({ x, y, w, h })
      el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`
      el.style.opacity = String(opacity)
    })
  })
  return null
}

export default function GalaxyScene(props: SceneProps) {
  const { mode, layout, colors, reducedMotion, lowPower } = props
  const selectedIndex = useMemo(
    () =>
      layout && props.selectedId ? layout.stars.findIndex((s) => s.id === props.selectedId) : -1,
    [layout, props.selectedId],
  )
  const counts = lowPower
    ? { bokeh: 160, logo: 9000, dust: 14000 }
    : { bokeh: 320, logo: 22000, dust: 38000 }

  return (
    <Canvas
      dpr={[1, lowPower ? 1.25 : 1.75]}
      gl={{ antialias: false, alpha: true, powerPreference: 'high-performance' }}
      camera={
        mode === 'logo'
          ? { position: [0, 0, 16], fov: 45, near: 0.1, far: 600 }
          : { position: GALAXY_CAMERA.toArray(), fov: 50, near: 0.1, far: 600 }
      }
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 0)
        gl.domElement.addEventListener('webglcontextlost', (e) => {
          e.preventDefault()
          props.onContextLost?.()
        })
      }}
    >
      <Bokeh count={counts.bokeh} reducedMotion={reducedMotion} />
      {mode === 'logo' && (
        <LogoParticles
          count={counts.logo}
          reducedMotion={reducedMotion}
          interactive={matchMedia('(hover: hover)').matches}
        />
      )}
      {mode === 'galaxy' && layout && (
        <>
          <Dust layout={layout} colors={colors} count={counts.dust} />
          <Core />
          <Links layout={layout} selectedIndex={selectedIndex} />
          <Stars
            layout={layout}
            colors={colors}
            selectedIndex={selectedIndex}
            reducedMotion={reducedMotion}
            onSelect={props.onSelect}
            onHover={props.onHover}
          />
          <CameraRig
            layout={layout}
            selectedIndex={selectedIndex}
            focus={props.focus}
            reducedMotion={reducedMotion}
          />
          {props.labels && <LabelProjector layout={layout} labels={props.labels} />}
        </>
      )}
    </Canvas>
  )
}
