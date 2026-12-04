/**
 * Shaders de partículas. Todas se dibujan como puntos con un brillo suave
 * (caída gaussiana) y mezcla aditiva: donde se juntan muchas, la luz se suma
 * y aparece el resplandor sin necesidad de post-procesado (más barato).
 */

/** Brillo suave común a todos los puntos. */
const SOFT_DOT = /* glsl */ `
  float softDot(vec2 uv, float hardness) {
    float d = length(uv - 0.5) * 2.0;
    return exp(-d * d * hardness) * (1.0 - smoothstep(0.85, 1.0, d));
  }
`

/**
 * Logo de partículas: cada partícula viaja de `aStart` (dispersa) a su sitio
 * en el logo (`position`) según `uProgress`, con un retraso propio para que
 * no lleguen todas a la vez. Cerca del puntero se apartan.
 */
export const logoVertex = /* glsl */ `
  attribute vec3 aStart;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aSeed;
  uniform float uProgress;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform vec3 uPointer;
  uniform float uPointerStrength;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float p = clamp(uProgress * 1.35 - aSeed * 0.35, 0.0, 1.0);
    p = p * p * (3.0 - 2.0 * p);
    vec3 pos = mix(aStart, position, p);
    // Respiración leve: las partículas nunca están quietas del todo.
    pos += vec3(
      sin(uTime * 0.7 + aSeed * 41.0),
      cos(uTime * 0.6 + aSeed * 23.0),
      sin(uTime * 0.5 + aSeed * 17.0)
    ) * 0.035;

    vec4 world = modelMatrix * vec4(pos, 1.0);
    vec2 away = world.xy - uPointer.xy;
    float dist = length(away);
    float push = uPointerStrength * (1.0 - smoothstep(0.0, 1.8, dist));
    world.xy += normalize(away + 1e-4) * push * 0.8;

    vec4 mv = viewMatrix * world;
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uPixelRatio * (30.0 / -mv.z);
    vColor = aColor;
    vAlpha = mix(0.35, 1.0, p);
  }
`

export const softFragment = /* glsl */ `
  ${SOFT_DOT}
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float a = softDot(gl_PointCoord, 5.0) * vAlpha;
    if (a < 0.003) discard;
    gl_FragColor = vec4(vColor * a, a);
  }
`

/** Polvo y estrellas de fondo: tamaño por partícula y parpadeo opcional. */
export const dustVertex = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aSeed;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uScale;
  uniform float uAlpha;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float twinkle = 0.75 + 0.25 * sin(uTime * (0.6 + aSeed) + aSeed * 50.0);
    gl_PointSize = min(aSize * (uScale / -mv.z), 18.0) * uPixelRatio;
    vColor = aColor;
    vAlpha = uAlpha * twinkle;
  }
`

/**
 * Estrellas-nota. `aIndex` permite resaltar la que está bajo el puntero y la
 * seleccionada sin rehacer la geometría.
 */
export const starVertex = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aSeed;
  attribute float aIndex;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uHover;
  uniform float uSelected;
  uniform float uFocus;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vRing;

  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    bool hovered = abs(aIndex - uHover) < 0.5;
    bool selected = abs(aIndex - uSelected) < 0.5;
    float twinkle = 0.85 + 0.15 * sin(uTime * 1.3 + aSeed * 60.0);
    float size = aSize * (selected ? 2.6 : hovered ? 2.0 : 1.0);
    // Tope: de cerca no deben convertirse en manchas enormes.
    gl_PointSize = min(size * (260.0 / -mv.z) * twinkle, selected ? 56.0 : 36.0) * uPixelRatio;
    vColor = (selected || hovered) ? mix(aColor, vec3(1.0), 0.55) : aColor;
    // Con una nota seleccionada, el resto baja un poco para que destaque.
    vAlpha = (selected || hovered) ? 1.0 : mix(1.0, 0.45, uFocus);
    vRing = selected ? 1.0 : 0.0;
  }
`

export const starFragment = /* glsl */ `
  ${SOFT_DOT}
  varying vec3 vColor;
  varying float vAlpha;
  varying float vRing;
  void main() {
    vec2 uv = gl_PointCoord;
    float d = length(uv - 0.5) * 2.0;
    float core = exp(-d * d * 22.0);
    float glow = softDot(uv, 6.0) * 0.85;
    float ring = vRing * exp(-pow((d - 0.75) / 0.06, 2.0)) * 0.9;
    float a = (core + glow + ring) * vAlpha;
    if (a < 0.003) discard;
    vec3 col = mix(vColor, vec3(1.0), core * 0.8);
    gl_FragColor = vec4(col * a, a);
  }
`

/** Núcleo: agujero negro con disco de acreción, dibujado en un plano que mira a cámara. */
export const coreVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

export const coreFragment = /* glsl */ `
  uniform float uTime;
  uniform vec3 uInner;
  uniform vec3 uOuter;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv - 0.5;
    float r = length(p) * 2.0;
    float ang = atan(p.y, p.x);
    float swirl = 0.85 + 0.15 * sin(ang * 3.0 - uTime * 0.8 + r * 10.0);
    float ring = exp(-pow((r - 0.3) / 0.09, 2.0)) * 0.9 * swirl;
    float halo = exp(-r * 3.2) * 0.9;
    float hole = smoothstep(0.16, 0.24, r);
    vec3 col = mix(uInner, uOuter, smoothstep(0.2, 0.9, r));
    float a = (ring + halo) * hole * (1.0 - smoothstep(0.8, 1.0, r));
    gl_FragColor = vec4(col * a, a);
  }
`
