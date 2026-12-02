# Plan del MVP: "Nebula" (nombre provisional)

> **Para Claude Code:** este documento es el plan de un proyecto nuevo. Trabaja por fases y en orden. Al acabar cada fase, para, enséñame lo hecho (capturas o demo y resumen) y espera mi OK antes de seguir. Si una decisión técnica del plan te parece mala o hay una opción claramente mejor, dímelo antes de implementarla, no después. No inventes el formato de datos de terceros: verifícalo siempre con ficheros reales.

---

## 1. Qué es

Una web que convierte tu historial con IA y tus notas en una **segunda memoria** que puedes ver, buscar y consultar:

1. **Importa** tus conversaciones de Claude y ChatGPT (sus ZIP de exportación) y las convierte en notas Markdown.
2. **Enriquece** las notas con IA: resumen, etiquetas y enlaces `[[...]]` entre conversaciones relacionadas.
3. Genera un **vault compatible con Obsidian**: carpeta de `.md` que puedes descargar o guardar en tu disco.
4. Lo muestra como una **galaxia 3D** navegable, con un panel de inicio y un buscador.
5. Te deja **preguntarle a tu memoria** ("¿cómo resolví el problema de CORS en Geofora?").

**Gancho del producto:** "Encuentra al instante esa solución que te dio la IA hace tres meses". La galaxia es el envoltorio llamativo; lo que aporta valor es encontrar y reutilizar.

## 2. Principios (no negociables)

1. **Local-first:** las notas y las conversaciones del usuario **nunca se envían ni se guardan en un servidor nuestro**. Todo se procesa en el navegador y se guarda en el disco del usuario o en IndexedDB.
2. **Cada usuario conecta su propia IA:** la app **no trae ninguna IA incluida** ni paga tokens por nadie. Cada usuario elige su proveedor y pone su clave, o conecta un modelo local. Las llamadas van del navegador directamente al proveedor, sin un backend intermediario que vea el contenido. Detalle en la sección 5.
3. **Compatible con Obsidian:** el vault resultante tiene que abrirse en Obsidian sin errores. Markdown estándar, `[[wikilinks]]` y frontmatter YAML.
4. **Útil antes que bonito:** el importador, el buscador y la lectura de notas tienen que funcionar bien antes de dedicar tiempo a efectos visuales.
5. **Rendimiento:** la galaxia tiene que ir fluida (objetivo ~60 fps) con **2.000 notas** en un portátil normal.

## 3. Stack propuesto

| Parte | Tecnología |
|---|---|
| Base | **React + Vite + TypeScript** |
| Estado | Zustand |
| Persistencia local | IndexedDB (con Dexie) y File System Access API para leer y escribir carpetas (con fallback de subir ZIP o carpeta y descargar ZIP) |
| ZIP | JSZip |
| Markdown | `gray-matter` (frontmatter), `react-markdown` + **DOMPurify** para renderizar |
| Búsqueda | MiniSearch |
| Galaxia 3D | `3d-force-graph` / `react-force-graph-3d` sobre Three.js. Si se queda corto en estética o rendimiento, react-three-fiber con shaders propios |
| IA | Capa de proveedores intercambiable: cada usuario conecta la suya (ver sección 5) |
| Tests | Vitest + Playwright para un par de flujos end-to-end |
| Estilo | Tailwind, con estética oscura y espacial |

## 4. Modelo de datos

```ts
type Note = {
  id: string;              // hash estable (p. ej. del id de conversación original)
  title: string;
  path: string;            // ruta dentro del vault, p. ej. "AI Chats/Claude/2026-11-05 Configurar CORS.md"
  group: string;           // carpeta de primer nivel → constelación en la galaxia
  source: "claude" | "chatgpt" | "manual" | "vault";
  created: string;         // ISO
  updated: string;
  tags: string[];
  summary?: string;        // generado por IA
  links: string[];         // ids de notas enlazadas ([[...]])
  content: string;         // markdown completo
};

type GraphData = {
  nodes: { id: string; title: string; group: string; size: number }[];   // size = nº de enlaces
  links: { source: string; target: string }[];
  groups: { name: string; count: number; color: string }[];
};
```

Estructura del vault generado:

```
MiVault/
├── AI Chats/
│   ├── Claude/
│   └── ChatGPT/
├── Notas/           # notas propias, si el usuario abre un vault existente
└── Nebula/
    └── index.md     # nota "Home" con estadísticas y enlaces a los temas principales
```

Frontmatter de cada nota de chat:

```yaml
---
title: Configurar CORS en Flask
source: claude
created: 2026-11-05
conversation_id: <id original>
tags: [flask, cors, geofora]
summary: >
  Resumen de 2-3 líneas generado por IA.
---
```

## 5. Conexión de IA: cada usuario trae la suya

### Proveedores soportados en el MVP

**Idea clave:** casi todos los proveedores aceptan el formato de la API de OpenAI (`/chat/completions`, `/models`, `/embeddings`). En vez de programar un adaptador por proveedor, hay **solo dos adaptadores** más una lista de **presets**:

| Adaptador | Presets (proveedor ya configurado) | Cómo se conecta | Notas |
|---|---|---|---|
| **1. Compatible con OpenAI** | **OpenRouter** ⭐ (recomendado por defecto) | API key | Cientos de modelos, algunos gratis. Publica precios, útil para estimar costes. Es la opción sugerida a quien no sepa cuál elegir |
| | **OpenAI** | API key | |
| | **Google Gemini** | API key | Usa su endpoint compatible con OpenAI |
| | **Ollama** (local) | URL (`http://localhost:11434/v1`) | **100 % privado y gratis**, nada sale del ordenador |
| | **LM Studio** (local) | URL (`http://localhost:1234/v1`) | Igual que Ollama |
| | **Personalizado** | URL base + key opcional | Groq, Mistral, DeepSeek, un servidor propio… |
| **2. Anthropic nativo** | **Claude** | API key | Su API tiene formato propio, por eso lleva adaptador aparte |

Un preset es solo configuración: nombre, URL base, si pide key, enlace a "dónde consigo mi key" e instrucciones de CORS si las necesita. **Añadir un proveedor compatible nuevo = añadir un preset, sin escribir código nuevo.**

Antes de implementar, **consulta la documentación oficial actual** de cada proveedor y verifica las URL base, los requisitos de CORS o cabeceras para llamadas desde el navegador (especialmente Anthropic y los modelos locales) y las diferencias de formato (por ejemplo, embeddings o streaming no soportados). No escribas nada de esto de memoria. Si un preset no es compatible al 100 % con lo que necesitamos, márcalo en la interfaz.

### Arquitectura

Una interfaz común con dos implementaciones. El resto de la app nunca sabe qué proveedor hay detrás:

```ts
interface AIProvider {
  kind: "openai-compatible" | "anthropic";
  preset: string;                               // "openrouter" | "openai" | "gemini" | "ollama" | "lmstudio" | "custom" | "claude"
  listModels(): Promise<Model[]>;
  chat(req: { model: string; messages: Msg[]; maxTokens?: number }): AsyncIterable<string>;  // streaming
  embed?(texts: string[], model: string): Promise<number[][]>;  // opcional
  estimateCost?(inputTokens: number, outputTokens: number, model: string): number | null;
}
```

### Requisitos

1. **Asistente de conexión:** elegir proveedor → pegar la key o la URL → botón **"Probar conexión"** que haga una petición mínima y muestre si funciona → elegir modelo de una lista obtenida del proveedor, no fija.
2. **Modelos por tarea:** el usuario puede elegir un modelo distinto para cada tarea (por ejemplo uno barato o local para resúmenes y etiquetas y uno potente para "Pregúntale a tu memoria"). Ofrece valores por defecto razonables.
3. **Varias conexiones guardadas** y cambio rápido entre ellas.
4. **Claves:** solo en local (IndexedDB), con opción de **cifrarlas con una contraseña del usuario** (Web Crypto, AES-GCM con clave derivada por PBKDF2) y un botón para borrarlas. Avisa con claridad de que una clave guardada en el navegador la puede leer cualquier extensión o script con acceso a la página.
5. **Errores claros:** clave inválida, sin saldo, límite de peticiones, CORS (con instrucciones para arreglarlo si es un modelo local) o modelo inexistente.
6. **Sin IA también funciona:** importar, ver la galaxia, buscar y leer funcionan sin conectar ninguna IA. La IA solo hace falta para enriquecer las notas y para el chat.
7. **Coste:** cuando el proveedor publica precios, estima el coste antes de los procesos por lotes. Con modelos locales indica "gratis". Si no hay precios, avisa de que no se puede estimar.

### Lo que NO se hace

- **No** usar las suscripciones de consumo de los usuarios (Claude Pro/Max, ChatGPT Plus…) mediante tokens OAuth o trucos no oficiales: incumple los términos de los proveedores y puede costarles el baneo de la cuenta. Si algún proveedor publica una vía **oficial** para que apps de terceros usen la suscripción, se valorará después del MVP.
- **No** pasar ninguna petición por un servidor nuestro.

---

## Fase 0: Preparación

1. Si este va a ser mi **Proyecto Intermodular II de 2.º DAW**, lee primero los requisitos del curso en el repo `jocarsa/ceac2627daw2` (GitHub) y dime qué exige que no esté en este plan: backend, base de datos, autenticación, documentación, despliegue… Los ajustamos antes de empezar.
2. Monta el proyecto (Vite + React + TS + Tailwind + ESLint + Prettier + Vitest) y un layout base: barra superior, vista principal y panel lateral.
3. Repo Git con commits pequeños y descriptivos.

**Criterio de aceptación:** `npm run dev`, `npm test` y `npm run build` funcionan sin errores.

## Fase 1: Importador de conversaciones

1. **Pídeme mis exportaciones reales** de Claude y ChatGPT para estudiar el formato. **No supongas la estructura del JSON.** Crea fixtures de test **anonimizados** a partir de ellas (sin contenido personal real dentro del repo).
2. Escribe parsers separados para Claude y para ChatGPT. Ojo: el formato de ChatGPT es un árbol de mensajes (hay que reconstruir la rama principal). Detecta automáticamente el proveedor a partir del ZIP.
3. Convierte cada conversación en una `Note`: título, fecha, mensajes formateados en Markdown (`**Tú:**` / `**Claude:**`), bloques de código respetados y frontmatter.
4. **Deduplicación:** si importo dos veces el mismo ZIP o un ZIP más nuevo, no se duplican las notas, solo se actualizan.
5. Antes de importar, muestra una vista previa con el número de conversaciones, el rango de fechas y una selección con casillas.

**Criterio de aceptación:** importo mis dos exportaciones reales, veo la lista de conversaciones y las notas se leen bien. Los tests de los parsers pasan.

## Fase 2: Vault (abrir, guardar, exportar)

1. **Abrir un vault existente:** elijo una carpeta local (o subo un ZIP como alternativa) y se leen todos los `.md`, su frontmatter y sus `[[enlaces]]`.
2. **Guardar:** escribir el vault en una carpeta local con la File System Access API, o descargarlo como ZIP.
3. Persistencia en IndexedDB para que, al recargar la web, siga todo ahí.
4. Botón **"Borrar todos mis datos"** que vacíe IndexedDB por completo.

**Criterio de aceptación:** el vault exportado se abre en Obsidian sin errores, los enlaces funcionan y el grafo de Obsidian muestra las conexiones.

## Fase 3: Lector de notas y búsqueda

1. Vista de nota: Markdown renderizado **y saneado con DOMPurify**, ya que el contenido importado no es de confianza. Muestra los metadatos y los **backlinks** (qué notas enlazan a esta).
2. Búsqueda global con MiniSearch en título, contenido y etiquetas, con resultados al instante y palabras resaltadas.
3. Navegación entre notas pulsando los `[[enlaces]]`.

**Criterio de aceptación:** con más de 500 notas, la búsqueda responde en menos de 100 ms y los backlinks son correctos.

## Fase 4: Conectar la IA y enriquecer las notas

1. Implementa la capa de proveedores y el asistente de conexión de la **sección 5**, en este orden: adaptador compatible con OpenAI, probado con los presets **OpenRouter** (nube) y **Ollama** (local); después el resto de presets; por último el adaptador nativo de **Claude**.
2. Para cada nota, en lotes:
   - **resumen** de 2-3 líneas,
   - **etiquetas** (reutilizando las que ya existen para no generar 300 etiquetas distintas),
   - **enlaces sugeridos** a otras notas relacionadas (usando título, etiquetas y resumen, no el texto completo, para ahorrar tokens).
3. **Antes de lanzar el proceso, enseña una estimación de coste** (número de notas × tokens aproximados según el modelo) y pide confirmación.
4. Barra de progreso, posibilidad de pausar y reanudar, reintentos con backoff y respeto de los límites de peticiones.
5. Los enlaces sugeridos se muestran para que el usuario los acepte o los rechace (de uno en uno o todos a la vez). No se escriben sin confirmación.

**Criterio de aceptación:**
- Conecto al menos **un proveedor en la nube y un modelo local**, el botón "Probar conexión" funciona y los errores (clave mala, CORS) se entienden.
- Enriquezco 50 notas con un modelo barato, el coste real se parece a la estimación y los enlaces sugeridos tienen sentido.
- Enriquezco las mismas notas con Ollama sin que salga ninguna petición a internet (compruébalo en la pestaña de red).

## Fase 5: La galaxia

1. Grafo 3D: cada nota es una estrella, cada enlace una línea tenue y cada `group` una **constelación** con su propio color y la etiqueta con el nombre y el número de ideas.
2. En el centro, el nodo "Home" con un efecto de **agujero negro o núcleo brillante** (shader o sprite con blending aditivo), un fondo de estrellas y polvo, y órbitas sutiles.
3. Interacciones:
   - al pasar el ratón, el título de la nota,
   - al hacer clic, la cámara vuela hasta la estrella y se abre el panel lateral con la nota,
   - al buscar, la cámara vuela al resultado,
   - filtros por grupo, fuente y etiqueta,
   - controles de zoom, centrar, pausar la animación y pantalla completa.
4. Tamaño de la estrella proporcional al número de enlaces.
5. **Rendimiento:** prueba con un dataset sintético de 2.000 notas y 5.000 enlaces. Si baja de unos 50 fps, optimiza (instancing, menos líneas, LOD) o cámbiate a react-three-fiber.

**Criterio de aceptación:** se ve espectacular, va fluido con 2.000 notas y llego a cualquier nota en 2 clics o con una búsqueda.

## Fase 6: Panel de inicio

Un panel de inicio superpuesto a la galaxia, inspirado en un "Second Brain":
- saludo según la hora,
- tarjetas con número de notas, número de ideas o secciones, número de enlaces y notas actualizadas esta semana (con minigráficas),
- notas por grupo (al hacer clic, vuela a esa constelación),
- notas más conectadas,
- actividad reciente y últimas conversaciones importadas.

**Criterio de aceptación:** los datos cuadran con el contenido real del vault.

## Fase 7: "Pregúntale a tu memoria"

1. Chat donde escribo una pregunta y la app busca las notas más relevantes (empieza con MiniSearch; valora embeddings después). Envía al modelo solo los fragmentos necesarios y responde **citando las notas usadas**, que se pueden pulsar.
2. Que el usuario vea siempre qué notas se han enviado al modelo, por transparencia.

**Criterio de aceptación:** pregunto por algo que sé que está en una conversación antigua y lo encuentra, citando la nota correcta.

## Fase 8: Onboarding y landing

1. Landing de una página que explique qué hace, deje claro que es local-first ("tus notas no salen de tu ordenador") y tenga una demo con datos de ejemplo.
2. Asistente de 3 pasos: **importar → enriquecer (opcional) → ver tu galaxia**.
3. **Modo demo** con un vault de ejemplo ficticio para probar sin datos propios.

**Criterio de aceptación:** alguien que no conoce el proyecto llega a ver su galaxia en menos de 5 minutos sin ayuda.

## Fase 9: Despliegue y documentación

1. Despliegue como web estática (GitHub Pages o mi VPS). Al ser local-first, no hace falta servidor.
2. Cabeceras de seguridad: CSP estricta que permita solo los dominios de los proveedores de IA, sin scripts de terceros innecesarios.
3. `README.md` con qué es, capturas o GIF, arquitectura (con diagrama), cómo ejecutarlo, privacidad y limitaciones.
4. Si es el proyecto final: la documentación adicional que pida el curso (según lo revisado en la Fase 0).

### Fase 9b (solo si el proyecto final exige backend)

Backend pequeño en Node/Express o Flask con base de datos, para cosas que **no** sean contenido personal: cuentas de usuario, preferencias de visualización y temas, o una "galaxia pública" opcional que comparta solo títulos y estructura, nunca contenido, y siempre con opt-in explícito. Mantén el principio local-first: el contenido de las notas no se sube.

---

## Seguridad y privacidad (revisar en cada fase)

- El contenido importado se trata como **no confiable**: siempre se sanea antes de renderizarlo (riesgo de XSS).
- Nada de analítica ni telemetría que envíe contenido. Si hay analítica, que sea anónima y solo de uso.
- La API key nunca aparece en logs, URLs ni errores.
- Las fixtures de test no contienen datos personales reales.

## Fuera del alcance del MVP

- Captura por Telegram e integración con Hermes Agent (el vault ya es compatible, así que Hermes podrá escribir en él más adelante).
- Sincronización en la nube entre dispositivos.
- App de escritorio con Tauri.
- Importar desde Gemini, Perplexity, Notion, etc.
- Monetización.
- **Servidor MCP de la memoria:** un pequeño servicio local para que el usuario consulte su vault desde Claude Desktop, ChatGPT u otro cliente MCP. Es la vía legítima para que use **su suscripción** con su memoria: en lugar de meter la suscripción en Nebula, se lleva Nebula a su app de IA.

## Checklist final del MVP

- [ ] Importa las exportaciones de Claude y ChatGPT sin duplicados.
- [ ] Abre y guarda vaults compatibles con Obsidian.
- [ ] Búsqueda instantánea, lector de notas con backlinks.
- [ ] Cada usuario conecta su propia IA con 2 adaptadores (compatible con OpenAI + Claude nativo) y presets: OpenRouter, OpenAI, Gemini, Ollama, LM Studio, personalizado y Claude, con prueba de conexión.
- [ ] Enriquecimiento con IA con estimación de coste y confirmación.
- [ ] Galaxia fluida con 2.000 notas.
- [ ] Panel de inicio con estadísticas reales.
- [ ] "Pregúntale a tu memoria" con citas.
- [ ] Onboarding en menos de 5 minutos y modo demo.
- [ ] Desplegado, documentado y sin datos personales en el servidor ni en el repo.
