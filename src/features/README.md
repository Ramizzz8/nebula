# Funcionalidades

Una carpeta por funcionalidad. Cada una agrupa sus componentes, lógica y tests,
y se crea cuando llega su fase:

| Carpeta      | Fase | Qué contiene                                                                                                        |
| ------------ | ---- | ------------------------------------------------------------------------------------------------------------------- |
| `import/`    | 1    | Lectura de ZIP (`readExport`), parsers por proveedor (`claude/`), deduplicación (`merge`), diálogo con vista previa |
| `vault/`     | 2    | Abrir y guardar vaults (File System Access API / ZIP), persistencia en IndexedDB                                    |
| `search/`    | 3    | Índice MiniSearch, buscador global                                                                                  |
| `notes/`     | 1-3  | Lista y lector (provisionales en la Fase 1); en la 3, Markdown renderizado, backlinks y `[[enlaces]]`               |
| `ai/`        | 4    | Capa de proveedores, asistente de conexión, enriquecimiento por lotes                                               |
| `galaxy/`    | 5    | Grafo 3D                                                                                                            |
| `dashboard/` | 6    | Panel de inicio                                                                                                     |
| `ask/`       | 7    | "Pregúntale a tu memoria"                                                                                           |

Código compartido entre funcionalidades: `src/lib/` (utilidades puras), `src/types/`
(modelo de datos), `src/stores/` (estado global) y `src/components/` (UI genérica).
