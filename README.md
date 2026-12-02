# Nebula

> En desarrollo. Nombre provisional.

Una web **local-first** que convierte tu historial con IA (exportaciones de Claude y ChatGPT) en una **segunda memoria**: notas Markdown compatibles con Obsidian, buscables, enriquecidas con la IA que tú elijas y navegables como una galaxia 3D.

- **Tus notas no salen de tu ordenador:** todo se procesa en el navegador.
- **Trae tu propia IA:** OpenRouter, OpenAI, Gemini, Claude o un modelo local (Ollama, LM Studio). Nebula no incluye ni paga ninguna IA.
- **Compatible con Obsidian:** Markdown estándar, `[[wikilinks]]` y frontmatter YAML.

## Desarrollo

Requiere Node 24.

```bash
npm install
npm run dev        # servidor de desarrollo
npm test           # tests (Vitest)
npm run lint       # oxlint
npm run format     # Prettier
npm run build      # build de producción en dist/
```

Plan del MVP: [docs/PLAN-nebula-mvp.md](docs/PLAN-nebula-mvp.md).
