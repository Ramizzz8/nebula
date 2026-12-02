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

Instalado hasta ahora: React, Vite, TypeScript, Tailwind v4 (`@tailwindcss/vite`), Zustand, JSZip, yaml, Vitest + jsdom + Testing Library, Playwright, oxlint y Prettier (con el plugin de Tailwind). El resto se instala en su fase.

Comandos: `npm run dev` · `npm test` · `npm run test:e2e` (reutiliza el servidor de desarrollo del puerto 5180) · `npm run check:real` (pasa el importador por las exportaciones reales de `../nebula-datos`; solo imprime cifras y escribe las notas en `../nebula-datos/salida-check`, fuera del repo) · `npm run lint` · `npm run build`.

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
- Previsualización desde la sesión de Claude: servidor `nebula` (puerto 5180) en el `.claude/launch.json` de la carpeta Github.

## Estado

- **Fase 0 (Preparación): terminada y aprobada por el usuario el 2026-12-02.** Layout base (barra superior con buscador desactivado, vista principal con estado vacío, panel lateral con Zustand y cierre con Escape), 3 tests; lint, test y build sin errores.
- **Fase 1 (Importador): parte de Claude terminada el 2026-12-02, pendiente de la demo con el usuario. Falta ChatGPT** (esperando su exportación, que irá en `C:\Users\Asus\dev\nebula-datos\chatgpt\`).
  - Hecho: lectura de varios ZIP (o `conversations.json` suelto) con detección por contenido; conversaciones, proyectos (nota índice + documentos) y memorias de Claude → `Note`; deduplicación (nueva / actualizada / sin cambios); diálogo con vista previa, filtro y casillas; lista y lector provisionales (Markdown como texto). 37 tests + 1 e2e. Con la exportación real: 125 notas (83 conversaciones, 27 memorias, 5 proyectos, 10 documentos) en ~0,3 s.
  - Las notas **no se guardan** todavía: al recargar se pierden (IndexedDB es la Fase 2).
- **Formatos de exportación** (estudiados con ficheros reales, solo estructura): [docs/formatos/claude.md](docs/formatos/claude.md). ChatGPT: pendiente de recibir la exportación.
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
- 2026-12-02 · Regla `jsx-a11y/prefer-tag-over-role` desactivada (obligaba a usar `<output>` para `role="status"`).
- Pendientes de decidir más adelante (avisado al usuario):
  - CSP estricta vs. preset "Personalizado" (URL arbitraria) → Fase 9.
  - Despliegue recomendado en el VPS (`nebula.andresrami.com`, Caddy permite cabeceras CSP) en vez de GitHub Pages → Fase 9.
  - Acceso de una web pública a Ollama/LM Studio en localhost (CORS + Local Network Access de Chrome) → verificar en Fase 4.
  - Saneado: `react-markdown` sin `rehype-raw` + `rehype-sanitize` en lugar de DOMPurify → Fase 3.
  - Al exportar, los `[[enlaces]]` se escriben por nombre de fichero (Obsidian resuelve así), con nombres únicos y estables → Fase 2. Ojo: los enlaces de la nota índice de un proyecto se escriben al importar; si `uniquePath` renombra un documento con " (2)", hay que regenerarlos desde `links` (ids) al exportar.
  - `group` = carpeta de primer nivel (hoy todo es "AI Chats", una sola constelación). Revisar en la Fase 5 (agrupar por fuente, proyecto o etiquetas).

## Entorno

- Windows 10, Node 24, npm 11, git 2.53, `gh` con la cuenta Ramizzz8.
