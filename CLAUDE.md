# Nebula (nombre provisional)

Web **local-first** que convierte el historial con IA (exportaciones de Claude y ChatGPT) y notas propias en una **segunda memoria**: notas Markdown compatibles con Obsidian, enriquecidas con IA, buscables, visibles como galaxia 3D y consultables por chat ("Pregúntale a tu memoria").

Plan completo: `docs/PLAN-nebula-mvp.md` (copia del plan original). Este fichero resume lo esencial; si hay conflicto, manda lo acordado con Andrés en el chat y se refleja aquí.

## Forma de trabajar (acordada con Andrés)

- Todo en **español** (código en inglés, textos de UI, commits y documentación en español).
- **Fase a fase y en orden.** Al terminar una fase: parar, enseñar lo hecho (demo que pueda probar + cómo probarlo) y **esperar su OK**.
- **Autonomía dentro de la fase (acordado el 2026-12-02, le resultaba tedioso aprobar cada detalle):** las decisiones técnicas las toma Claude con criterio razonable y las apunta en "Decisiones tomadas". Solo se pregunta durante una fase si es una decisión de producto importante, si hace falta algo del usuario (ficheros, cuentas) o si aparece un problema serio. Nada de pedir aprobación de planes detallados por pasos.
- **No inventar formatos** de APIs ni exportaciones: documentación oficial actual o ficheros reales del usuario.
- **Commits pequeños** y descriptivos al acabar cada paso que funcione.
- Explicar brevemente las decisiones técnicas importantes, en términos de producto e ingeniería. Es un **proyecto personal**: nada de enfoque escolar (ni "defenderlo", ni memorias, ni requisitos de curso).
- Actualizar la sección "Estado" de este fichero al acabar cada fase.

## Principios (no negociables)

1. **Local-first:** el contenido del usuario nunca pasa ni se guarda en un servidor nuestro. Navegador + IndexedDB + disco del usuario.
2. **Cada usuario trae su IA:** ninguna IA incluida. Llamadas directas navegador → proveedor. Dos adaptadores (compatible con OpenAI + Anthropic nativo) y presets (OpenRouter, OpenAI, Gemini, Ollama, LM Studio, personalizado, Claude). Nada de usar suscripciones de consumo por vías no oficiales.
3. **Compatible con Obsidian:** Markdown estándar, `[[wikilinks]]`, frontmatter YAML.
4. **Útil antes que bonito:** importador, buscador y lector primero; efectos después.
5. **Rendimiento:** galaxia a ~60 fps con 2.000 notas y 5.000 enlaces.

## Stack

React 19 + Vite 8 + TypeScript 7 · Zustand · Dexie (IndexedDB) · File System Access API (con fallback ZIP) · JSZip · yaml (frontmatter) · react-markdown (saneado) · MiniSearch · react-force-graph-3d / Three.js · Tailwind v4 (tema oscuro espacial) · Vitest + Testing Library + Playwright (Chrome del sistema) · oxlint + Prettier.

Instalado hasta ahora: React, Vite, TypeScript, Tailwind v4 (`@tailwindcss/vite`), Zustand, Dexie, JSZip, yaml, Vitest + jsdom + Testing Library + fake-indexeddb, Playwright, oxlint y Prettier (con el plugin de Tailwind). El resto se instala en su fase.

Comandos: `npm run dev` · `npm test` · `npm run test:e2e` (levanta su propio servidor en el puerto 5199) · `npm run check:real` (pasa importador y exportación por los datos reales de `../nebula-datos`; solo imprime cifras y escribe el vault en `../nebula-datos/vault-prueba`, fuera del repo) · `npm run lint` · `npm run build`.

## Seguridad y privacidad (revisar en cada fase)

- Contenido importado = **no confiable**: siempre saneado antes de renderizar.
- Sin telemetría que envíe contenido.
- La API key nunca en logs, URLs ni mensajes de error.
- Fixtures de test **anonimizadas**: ningún dato personal real en el repo.

## Convenciones

- Código y nombres en inglés; UI, commits, README y comentarios explicativos en español.
- Commits: `tipo: descripción` en español (`feat:`, `fix:`, `test:`, `docs:`, `chore:`, `refactor:`).
- Antes de cada commit: `npm run lint`, `npm test`, `npm run build` y `npm run format:check` sin errores.
- Estructura: `src/features/<funcionalidad>/` (ver `src/features/README.md`), `src/components/` (UI genérica: `layout/`, `icons/`), `src/stores/` (Zustand), `src/types/` (modelo `Note`/`GraphData`), `src/lib/` (utilidades puras) y `src/test/setup.ts`.
- Tema: tokens en `@theme` de `src/index.css` (`space-*` fondos, `star-*` texto, `nebula-*` acento, `cyan-glow`). Sin fuentes ni recursos externos.
- Iconos SVG propios en `src/components/icons` (sin librería).
- Tests junto al código (`*.test.ts(x)`); el estado de Zustand se resetea en `beforeEach`. Fixtures **sintéticas** en `src/test/fixtures/` (reproducen la estructura real, sin contenido real). E2E en `e2e/`. `tsconfig.tools.json` comprueba los tipos de e2e, scripts y configuraciones.
- Previsualización desde la sesión de Claude: servidor `nebula` (puerto 5182) en el `.claude/launch.json` de la carpeta Github (el 5180 lo usan otros proyectos). El navegador integrado no tiene `showDirectoryPicker`: ahí solo se ven las opciones de ZIP.

## Estado

- **Fase 0 (Preparación): terminada y aprobada por el usuario el 2026-12-02.** Layout base (barra superior con buscador desactivado, vista principal con estado vacío, panel lateral con Zustand y cierre con Escape), 3 tests; lint, test y build sin errores.
- **Fase 1 (Importador): terminada el 2026-12-04** (Claude el 2026-12-02; ChatGPT el 2026-12-04 con la exportación real del usuario).
  - Hecho: lectura de varios ZIP (o JSON suelto) con detección por contenido; conversaciones, proyectos (nota índice + documentos) y memorias de Claude → `Note`; conversaciones de ChatGPT (`conversations-NNN.json`) → `Note`; deduplicación; diálogo con vista previa, filtro y casillas.
- **Fase 2 (Vault): terminada el 2026-12-03; el usuario abrió el vault en Obsidian y pasó a la Fase 3.**
  - Persistencia en IndexedDB (Dexie): se guardan solo las notas que cambian, se cargan al arrancar, se pide almacenamiento persistente.
  - Enlaces: `src/lib/wikilinks.ts` extrae `[[...]]` (ignora código) y resuelve como Obsidian; `links` se recalcula del contenido tras cada importación.
  - Exportar: frontmatter + Home `Nebula/index.md`; ZIP o carpeta local (File System Access API) sin borrar nada ni pisar ficheros editados fuera (se listan como conflicto y se pueden sobrescribir a mano). La carpeta elegida se recuerda (handle en IndexedDB).
  - Abrir vault: carpeta (File System Access o `webkitdirectory`) o ZIP; ignora `.obsidian`, carpetas con punto y no-Markdown; misma vista previa que importar (`ImportPreview`).
  - "Borrar todos mis datos" con confirmación.
  - Con datos reales: 122 notas → 123 ficheros (con la Home), YAML legible en todos, 0 enlaces sin resolver, ida y vuelta sin cambios. 56 tests + 2 e2e (Chrome real: recarga, descarga del ZIP, borrado).
- **Fase 3 (Lector y búsqueda): terminada el 2026-12-04; el usuario pidió antes el diseño (no hubo OK explícito).**
  - Lector: Markdown renderizado y saneado, `[[enlaces]]` navegables con "← Volver", enlaces rotos marcados, callouts plegables, etiquetas/resumen si existen y sección "Enlazada desde" (backlinks).
  - Búsqueda global (Ctrl+K o `/`): MiniSearch en título, etiquetas y contenido; resultados con título y fragmento resaltados; teclado completo.
  - Con datos reales (1104 notas, 7,1 MB de texto): consultas de 0,1 a 6 ms; indexar ~1,4 s, por trozos para no congelar la interfaz. 74 tests + 3 e2e.
- **Diseño (galaxia y logo de partículas, adelanta parte de la Fase 5): terminado y aprobado el 2026-12-04.**
  - Bienvenida: el logo de Nebula se forma con ~22.000 partículas que llegan dispersas y se apartan del puntero (técnica tipo onestic.com, con nuestro logo).
  - Galaxia: cada constelación (Claude, ChatGPT, Proyectos, Memoria, carpetas de un vault) es un brazo espiral; lo reciente, cerca del núcleo; tamaño según enlaces. Hover con título, clic abre la nota y la cámara vuela a ella; la búsqueda también vuela; leyenda navegable con teclado.
  - Usabilidad: vista Galaxia/Lista recordada; sin WebGL, con pérdida de contexto o con render por software → lista; movimiento reducido respetado; aviso de ayuda descartable; leyenda plegable en móvil; etiquetas sin solaparse; tooltip que no se sale.
  - 79 tests + 4 e2e. 144 FPS con 1.100 notas a 1400×860 (Playwright, Chrome real).
- **Fase 4 (IA y enriquecimiento): terminada el 2026-12-04, pendiente del OK del usuario.**
  - Conexiones: 7 presets (OpenRouter, Ollama, LM Studio, Claude, OpenAI, Gemini, personalizado) con dos adaptadores; asistente con "Probar conexión", modelos de la lista del proveedor (con filtro y precios), modelo por tarea, varias conexiones, claves opcionalmente cifradas, "Borrar todas las claves". Detalle en [docs/proveedores-ia.md](docs/proveedores-ia.md).
  - Enriquecimiento por lotes: resumen + etiquetas (reutiliza las existentes) y enlaces sugeridos; estimación de tokens/coste y confirmación; progreso, pausa/reanudar (sobrevive a recargar), reintentos con backoff y `Retry-After`. Sigue aunque se cierre el diálogo (progreso en la barra superior).
  - Enlaces sugeridos: aceptar/rechazar de uno en uno o todos (en la nota o en el diálogo); al aceptar se escriben en la nota bajo "## Notas relacionadas".
  - Probado de verdad con Ollama (`qwen2.5:3b-instruct`): 8 notas, todo en `localhost`, ninguna petición a internet. Un 3B resume bien pero etiqueta flojo y nunca sugiere enlaces (aunque la preselección local acierta): para enlaces en local, mejor ≥ 7B. OpenRouter/Claude sin probar con clave real (falta la del usuario).
  - Prueba del usuario con OpenRouter + `openai/gpt-4.1-mini` (2026-12-05): 50 notas, 0 fallidas, 84 enlaces; coste en Nebula 0,061 $ y en OpenRouter 0,06 $. Resúmenes bien; etiquetas 8/10: reutilizaba etiquetas de la persona (sus estudios, su país) en chats que no iban de eso → corregido (ver decisiones). La estimación no salía porque los precios solo vivían en memoria → ahora se piden al abrir el diálogo.
  - Añadido tras la prueba: selector "Qué notas" en Enriquecer (pendientes / rehacer las ya enriquecidas / todas; rehacer sustituye las etiquetas de la IA y conserva las del usuario y los enlaces aceptados) y botón "Quitar" en "Notas relacionadas".
  - 120 tests + 5 e2e (el de IA, con un proveedor simulado: clave mala, conectar, enriquecer, aceptar y quitar enlace, recargar).
- **Formatos de exportación** (estudiados con ficheros reales, solo estructura): [docs/formatos/claude.md](docs/formatos/claude.md) y [docs/formatos/chatgpt.md](docs/formatos/chatgpt.md).
  - Claves de Claude: llega un manifiesto + varios ZIP por categoría (la app acepta varios a la vez y detecta por rutas internas); el Markdown se genera desde `content[]`, nunca desde `text`; los mensajes forman un árbol con ramas y sin rama activa marcada; `light_metadata` nunca se lee.
- Fases: 0 Preparación · 1 Importador · 2 Vault · 3 Lector y búsqueda · 4 IA y enriquecimiento · 5 Galaxia · 6 Panel de inicio · 7 Pregúntale a tu memoria · 8 Onboarding y landing · 9 Despliegue y documentación. (La 9b no aplica.)

## Decisiones tomadas

- 2026-12-02 · **Proyecto personal** (no de clase). Sin documentación académica ni backend obligatorio.
- 2026-12-02 · **oxlint en vez de ESLint** (elegido por el usuario): la plantilla oficial de Vite trae TypeScript 7 y oxlint, y `typescript-eslint` 8.74 solo admite TypeScript < 6.1.
- 2026-12-02 · Código en `C:\Users\Asus\dev\nebula`, **fuera de OneDrive** (OneDrive corrompía `node_modules` en otros proyectos). Repo público `Ramizzz8/nebula`.
- 2026-12-02 · **`yaml` en vez de `gray-matter`** para el frontmatter: gray-matter lleva años sin mantenimiento, usa js-yaml 3 y necesita `Buffer` de Node en el navegador.
- 2026-12-02 · **Modelo `Note` ampliado** con `kind` (`conversation | memory | project | document | note`) y `sourceId` (id original).
- 2026-12-02 · **Importador de Claude** (ver docs/formatos/claude.md):
  - Rama elegida: la que termina en el mensaje más reciente; sin árbol (padres null) → orden del array.
  - Se omiten razonamiento (`thinking`), resultados de herramientas, `injected_prompt_block` y `token_budget`. Las llamadas a herramientas se resumen en una línea `> 🔧 Herramientas: web_search ×2`.
  - Adjuntos con texto → callout plegable de Obsidian `> [!note]- 📎 nombre`; ficheros sin contenido → `📎 nombre`; imágenes → `*[imagen]*`; citas web → lista **Fuentes**.
  - El `summary` de Claude (~2.000 caracteres de Markdown) va como callout plegable `> [!summary]- Resumen de Claude` al principio del cuerpo, **no** como `summary` de la nota (ese es el resumen corto de la Fase 4).
  - Sin título → primera línea del primer mensaje del usuario. Conversaciones vacías → omitidas.
  - Rutas: `AI Chats/Claude/AAAA-MM-DD Título.md`, `AI Chats/Claude/Proyectos/<Proyecto>/…`, `AI Chats/Claude/Memoria/…` (sin la carpeta `memories/`; carpetas con uuid de proyecto → nombre del proyecto). Proyectos de ejemplo (`is_starter_project`) y ficheros de memoria con solo frontmatter → omitidos.
  - Ids: `stableHash('claude:conversation:<uuid>')` y equivalentes; reimportar da el mismo id.
  - Deduplicación: "sin cambios" si título y contenido son iguales; al actualizar se conserva la ruta (no se rompen enlaces si cambia el título) y se unen etiquetas, enlaces y resumen existentes. Las "sin cambios" salen desmarcadas en la vista previa.
- 2026-12-03 · **Vault (Fase 2):**
  - Frontmatter: `title, source, kind, created, updated` (solo fecha), `conversation_id` (conversaciones), `tags`, `summary` y `nebula_id`. `nebula_id` permite reabrir el vault sin duplicar. Notas sin `nebula_id` (vaults ajenos): id = hash de la ruta en minúsculas.
  - `links` siempre se deriva del contenido (no se fusiona al reimportar). Los enlaces que genera Nebula usan el nombre si es único y la ruta + alias si no (`wikiLinkTo`); los de proyectos de Claude, siempre ruta + alias.
  - Home `Nebula/index.md` con `nebula_generated: true`: se reescribe en cada guardado y no se importa al leer.
  - Guardar en carpeta: nunca borra; si el fichero existe con otro contenido no lo pisa (conflicto) salvo confirmación; la Home siempre se reescribe. "Abrir carpeta" la pide en modo lectura/escritura y la recuerda como carpeta de guardado.
  - Notas de vaults ajenos: `source: vault`, `kind: note`, `group` = carpeta de primer nivel (o "Vault" en la raíz), etiquetas del frontmatter (lista o texto). No se leen etiquetas `#` del texto ni adjuntos.
  - Dexie: base `nebula`, tablas `notes (id, path, updated)` y `settings (key)`.
  - Aviso de Vite: el bundle pasa de 500 kB. Se resolverá con carga diferida en la Fase 5 (Three.js pesa mucho más).
- 2026-12-04 · **Importador de ChatGPT** (ver docs/formatos/chatgpt.md):
  - Rama: la que acaba en `current_node`. Solo roles `user`/`assistant`; se omiten `thoughts` y `reasoning_recap`.
  - Los marcadores de uso privado (U+E200–U+E206) se limpian: las entidades y `url` dejan su texto visible, el resto se borra; las URLs de `content_references` van a **Fuentes**. `check:real` falla si queda alguno.
  - Imágenes → `*[imagen]*`; notas de voz → `🎙️ transcripción`; adjuntos no imagen → `📎 nombre`.
  - Rutas `AI Chats/ChatGPT/AAAA-MM-DD Título.md`; id `stableHash('chatgpt:conversation:<id>')`.
  - Las conversaciones de proyectos (`g-p-…`) van con las demás: el ZIP no trae nombres de proyecto.
  - `user.json` y `user_settings.json` nunca se leen; los `.dat` no se descomprimen.
- 2026-12-04 · **Lector y búsqueda (Fase 3):**
  - Saneado con `react-markdown` (sin `rehype-raw`) + `rehype-sanitize` (lista blanca de GitHub + `open` en `<details>`), en vez de DOMPurify: no hay HTML intermedio que limpiar y el saneado va en el mismo árbol.
  - Las imágenes remotas no se cargan (se muestran como enlace): evita píxeles de rastreo. Enlaces externos con `noopener noreferrer nofollow`.
  - `[[enlaces]]` y callouts con plugins de remark propios (`remarkObsidian.ts`), sobre el árbol Markdown: el código nunca se toca. Enlace → `#nota:<destino>`, que el lector pinta como botón.
  - Historial de navegación en el store (`openLinkedNote`/`goBack`, máx. 50); elegir desde lista o búsqueda empieza historial nuevo.
  - MiniSearch: tokenizador Unicode, sin tildes ni mayúsculas, prefijo (>2 letras), erratas leves (>4 letras), `AND`, título ×4 y etiquetas ×3. Índice único fuera de React, sincronizado por identidad de objeto (solo reindexa lo que cambia) y en cola.
  - Estilos del Markdown propios en `index.css` (`.markdown`) en vez de `@tailwindcss/typography`.
- 2026-12-04 · **Diseño: galaxia y logo de partículas:**
  - `three` + `@react-three/fiber`, sin drei ni postprocessing: el brillo sale de mezcla aditiva y puntos gaussianos (más ligero). Galaxia propia en vez de `react-force-graph-3d`: el layout de galaxia espiral es la idea del producto y un grafo de fuerzas no la da.
  - Constelaciones por fuente/tipo (resuelve el pendiente de `group`); vaults ajenos, por carpeta de primer nivel. Máx. 7 brazos; el resto, "Otras notas". Layout determinista (semilla = id).
  - La escena va en un chunk diferido (~950 kB); el principal sigue avisando de tamaño (769 kB) → revisar en la Fase 9.
  - Detección de render por software (SwiftShader/llvmpipe) y equipos modestos (táctil o ≤ 2 núcleos): menos partículas y lista por defecto.
  - `react/immutability` de oxlint desactivada solo en `GalaxyScene.tsx`: en R3F se mutan uniforms y objetos de Three en `useFrame` por diseño.
- 2026-12-04 · **IA y enriquecimiento (Fase 4):**
  - Adaptador compatible con OpenAI con `fetch` (sin SDK de OpenAI: es solo HTTP + SSE y sirve para 6 presets). Claude con el SDK oficial `@anthropic-ai/sdk` (`dangerouslyAllowBrowser`, `maxRetries: 0` porque reintenta Nebula), cargado bajo demanda (chunk aparte de ~410 kB).
  - Conexiones en IndexedDB (`settings`: `ai:connections`, `ai:active`). Cifrado opcional: PBKDF2-SHA-256 600.000 iteraciones + AES-GCM; la clave descifrada solo vive en memoria.
  - Enlaces sugeridos en dos pasos: preselección local con MiniSearch (BM25 sobre título, etiquetas y resumen; sin palabras de relleno de chat; candidatas ≥ 20 % de la mejor; máx. 12) y la IA elige entre ellas. Así nunca se manda el texto completo de otras notas.
  - Salvaguardas para modelos pequeños: una etiqueta reutilizada solo se acepta si aparece en la nota (copiaban la lista entera) y un enlace solo si las notas comparten etiqueta.
  - 2026-12-05, tras la prueba con GPT-4.1 Mini: una etiqueta reutilizada necesita **todas** sus palabras como palabras de la nota (por raíz; las cortas, exactas o en plural; "web" ya no vale por "website"). El prompt pide etiquetas del tema y no de la persona, y el vocabulario va en orden alfabético (por frecuencia, el modelo elegía las primeras).
  - `enrichment.tags` guarda qué etiquetas puso la IA, para sustituirlas al rehacer. En notas enriquecidas antes de esto: en chats importados todas se consideran de la IA (las exportaciones no traen etiquetas); en las demás se conservan.
  - Rehacer = vaciar `enrichment.contentHash` de las elegidas antes de empezar: así siguen pendientes aunque se recargue a mitad.
  - Quitar un enlace aceptado lo borra del bloque y lo añade a `rejectedLinks`. El lector muestra el bloque aparte del Markdown, con su botón.
  - Enlaces aceptados → bloque `## Notas relacionadas` al final del contenido (Obsidian los ve como enlaces normales). Al reimportar se conserva y no cuenta como cambio. Rechazados → `rejectedLinks`, no se vuelven a proponer.
  - Nuevos campos de `Note`: `enrichment` (modelo, fecha, hash del contenido, `linksAt`), `suggestedLinks`, `rejectedLinks`. Si el contenido cambia (hash distinto), la nota vuelve a quedar pendiente.
  - Concurrencia: 3 en la nube, 1 en local; ante un 429 baja a 1. Errores de clave/saldo/modelo paran el lote; respuestas ilegibles cuentan como fallidas y siguen.
  - Estimación: ~3,5 caracteres/token; precio solo con OpenRouter (Claude, OpenAI y Gemini no publican precios por API: se muestran solo tokens). Aviso de que los modelos que razonan gastan más.
- 2026-12-02 · Regla `jsx-a11y/prefer-tag-over-role` desactivada (obligaba a usar `<output>` para `role="status"`).
- Pendientes de decidir más adelante (avisado al usuario):
  - CSP estricta vs. preset "Personalizado" (URL arbitraria) → Fase 9.
  - Despliegue recomendado en el VPS (`nebula.andresrami.com`, Caddy permite cabeceras CSP) en vez de GitHub Pages → Fase 9.
  - Acceso de una web pública a Ollama/LM Studio en localhost (CORS + Local Network Access de Chrome): en local (localhost) funciona; con dominio público → verificar en Fase 9.
  - OpenAI y Gemini desde el navegador (CORS) sin comprobar con clave real.
  - Caso raro: si `uniquePath` renombra un documento de proyecto con " (2)" (choque de nombres), el enlace de su nota índice no resolvería. Si pasa, regenerar los enlaces de la nota índice desde las rutas finales.

## Entorno

- Windows 10, Node 24, npm 11, git 2.53, `gh` con la cuenta Ramizzz8.
