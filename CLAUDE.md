# Nebula (nombre provisional)

Web **local-first** que convierte el historial con IA (exportaciones de Claude y ChatGPT) y notas propias en una **segunda memoria**: notas Markdown compatibles con Obsidian, enriquecidas con IA, buscables, visibles como galaxia 3D y consultables por chat ("Pregúntale a tu memoria").

Plan completo: `docs/PLAN-nebula-mvp.md` (copia del plan original). Este fichero resume lo esencial; si hay conflicto, manda lo acordado con Andrés en el chat y se refleja aquí.

## Forma de trabajar (acordada con Andrés)

- Todo en **español** (código en inglés, textos de UI, commits y documentación en español).
- **Fase a fase y en orden.** Al terminar una fase: parar, enseñar lo hecho (capturas/demo + cómo probarlo) y **esperar su OK**.
- Si una decisión del plan parece mala o mejorable, **decirlo antes** de implementarla.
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

React 19 + Vite 8 + TypeScript 7 · Zustand · Dexie (IndexedDB) · File System Access API (con fallback ZIP) · JSZip · gray-matter · react-markdown (saneado) · MiniSearch · react-force-graph-3d / Three.js · Tailwind v4 (tema oscuro espacial) · Vitest + Testing Library (+ Playwright desde la Fase 1) · oxlint + Prettier.

Instalado hasta ahora (Fase 0): React, Vite, TypeScript, Tailwind v4 (`@tailwindcss/vite`), Zustand, Vitest + jsdom + Testing Library, oxlint y Prettier (con el plugin de Tailwind). El resto se instala en su fase.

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
- Tests junto al código (`*.test.ts(x)`); el estado de Zustand se resetea en `beforeEach`.
- Previsualización desde la sesión de Claude: servidor `nebula` (puerto 5180) en el `.claude/launch.json` de la carpeta Github.

## Estado

- **Fase 0 (Preparación): terminada y aprobada por el usuario el 2026-12-02.** Layout base (barra superior con buscador desactivado, vista principal con estado vacío, panel lateral con Zustand y cierre con Escape), 3 tests; lint, test y build sin errores.
- **Siguiente: Fase 1 (Importador).** Bloqueada hasta tener las exportaciones reales de Claude y ChatGPT del usuario (guardadas fuera del repo, p. ej. en `C:\Users\Asus\dev\nebula-datos\`).
- Lo que se sabe del formato de **exportación de Claude** (manifiesto real del 2026-12-02; el contenido de los ZIP aún no se ha visto):
  - No llega un único ZIP: llega un **manifiesto JSON** (`manifest-<uuid>-...json`, versión `"1.0"`) con `data_files[]`, cada uno con `export_url`, `category`, `part` y `filename`.
  - Categorías vistas: `conversations`, `projects`, `memories`, `light_metadata`, `frames`, `claude_code_cloud`. Ficheros `<categoria>-000.zip`; el campo `part` indica que una categoría grande puede venir en **varios ZIP** (`-001`, `-002`…).
  - Los enlaces caducan a las 24 h, pueden dejar de funcionar tras usarse y requieren la sesión de claude.ai: la app **no puede descargarlos** (ni debe: sería pasar por la cuenta del usuario). El usuario los descarga y la app acepta **varios ZIP a la vez**.
  - El manifiesto contiene URLs de descarga personales: nunca al repo ni a las fixtures.
- Fases: 0 Preparación · 1 Importador · 2 Vault · 3 Lector y búsqueda · 4 IA y enriquecimiento · 5 Galaxia · 6 Panel de inicio · 7 Pregúntale a tu memoria · 8 Onboarding y landing · 9 Despliegue y documentación. (La 9b no aplica.)

## Decisiones tomadas

- 2026-12-02 · **Proyecto personal** (no de clase). Sin documentación académica ni backend obligatorio.
- 2026-12-02 · **oxlint en vez de ESLint** (elegido por el usuario): la plantilla oficial de Vite trae TypeScript 7 y oxlint, y `typescript-eslint` 8.74 solo admite TypeScript < 6.1.
- 2026-12-02 · Código en `C:\Users\Asus\dev\nebula`, **fuera de OneDrive** (OneDrive corrompía `node_modules` en otros proyectos). Repo público `Ramizzz8/nebula`.
- Pendientes de decidir más adelante (avisado al usuario):
  - CSP estricta vs. preset "Personalizado" (URL arbitraria) → Fase 9.
  - Despliegue recomendado en el VPS (`nebula.andresrami.com`, Caddy permite cabeceras CSP) en vez de GitHub Pages → Fase 9.
  - Acceso de una web pública a Ollama/LM Studio en localhost (CORS + Local Network Access de Chrome) → verificar en Fase 4.
  - Saneado: `react-markdown` sin `rehype-raw` + `rehype-sanitize` en lugar de DOMPurify → Fase 3.
  - Al exportar, los `[[enlaces]]` se escriben por nombre de fichero (Obsidian resuelve así), con nombres únicos y estables → Fases 1-2.

## Entorno

- Windows 10, Node 24, npm 11, git 2.53, `gh` con la cuenta Ramizzz8.
