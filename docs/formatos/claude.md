# Formato de la exportación de Claude (claude.ai)

Estudiado el 2026-12-02 sobre una exportación real (89 conversaciones, 878 mensajes). Aquí solo se describe la **estructura**: ningún contenido real.

Lo que no aparece aquí no se ha visto en ficheros reales y no se debe suponer. Si una exportación futura trae algo distinto, el parser tiene que avisar en lugar de romperse.

## Cómo llega

1. Claude envía un **manifiesto JSON** (`manifest-<uuid>-<n>-<fecha>.json`, `"version": "1.0"`):
   ```json
   {
     "instructions": "…",
     "created_at": "ISO",
     "total_files": 6,
     "data_files": [
       {
         "batch_index": 0,
         "export_url": "https://claude.ai/export/…",
         "category": "conversations",
         "part": 0,
         "filename": "conversations-000.zip"
       }
     ],
     "version": "1.0"
   }
   ```
2. Cada `data_files[]` es un **ZIP aparte**. Los enlaces caducan a las 24 h, pueden dejar de funcionar después de usarse una vez y requieren la sesión de claude.ai. El usuario los descarga a mano. `part` indica que una categoría puede venir en varios ZIP (`-000`, `-001`…).

| ZIP                         | Contenido                                                                                        | ¿Lo usa Nebula?                        |
| --------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------- |
| `conversations-NNN.zip`     | `conversations.json`                                                                             | **Sí (Fase 1)**                        |
| `projects-NNN.zip`          | `projects/<uuid>.json`, uno por proyecto                                                         | Candidato (ver abajo)                  |
| `memories-NNN.zip`          | `memories/<uuid>.json`                                                                           | Candidato (ver abajo)                  |
| `frames-NNN.zip`            | `artifacts/<uuid>/artifact.json` + `versions/<id>.html` o `versions/<id>/…` (md, js, css, woff2) | No en el MVP                           |
| `claude_code_cloud-NNN.zip` | `claude_code_cloud/routines.json`, `routine_runs.json`                                           | No                                     |
| `light_metadata-NNN.zip`    | `users.json` (nombre, email, teléfono), `login_history.json`                                     | **Nunca**: datos de cuenta, no se leen |

La detección de proveedor y de categoría se hace por las **rutas internas del ZIP**, no por el nombre del fichero, porque el usuario puede renombrarlo.

## `conversations.json`

Array de conversaciones:

```ts
type ClaudeConversation = {
  uuid: string
  name: string // puede ser "" (sin título)
  summary: string // puede ser "" (vacío en ~30 %)
  created_at: string // ISO con microsegundos y zona: 2026-01-01T10:00:00.123456+00:00
  updated_at: string
  account: { uuid: string }
  chat_messages: ClaudeMessage[] // puede ser [] (conversación vacía)
}

type ClaudeMessage = {
  uuid: string
  sender: 'human' | 'assistant'
  created_at: string
  updated_at: string
  text: string // NO usar: ver abajo
  content: ContentBlock[] // fuente de verdad; puede ser []
  attachments: {
    file_name: string
    file_size: number
    file_type: string
    extracted_content: string
  }[]
  files: { file_uuid: string; file_name: string | null }[] // sin contenido
  parent_message_uuid: string | null
}
```

No hay ningún campo con el proyecto al que pertenece la conversación ni con la rama activa.

### Árbol de mensajes

- `parent_message_uuid` forma un **árbol**. El primer mensaje cuelga de la raíz centinela `00000000-0000-4000-8000-000000000000`, que no está en el array.
- **Ramas:** al editar un mensaje o regenerar una respuesta, un mismo padre tiene varios hijos (4 de 89 conversaciones). No viene indicado qué rama es la activa.
- **Formato antiguo:** en algunas conversaciones todos los mensajes tienen `parent_message_uuid: null` (4 de 89). En ese caso no hay árbol y se usa el orden del array.
- El array viene en **orden cronológico** por `created_at`.
- Algunas veces hay dos mensajes seguidos del mismo `sender`.

### `text` frente a `content`

`text` es una versión aplanada para otros clientes. Mezcla los textos con marcadores como "This block is not supported on your current device yet." y "Viewing artifacts created via the Analysis Tool…", y a veces incluye el razonamiento interno. **El Markdown se genera a partir de `content`.**

### Bloques de `content` (`type`)

| type                    | Frecuencia | Campos útiles                                                            | Tratamiento propuesto                   |
| ----------------------- | ---------- | ------------------------------------------------------------------------ | --------------------------------------- |
| `text`                  | 1.248      | `text`, `citations[]` (`details.type: web_search_citation`)              | Contenido principal                     |
| `thinking`              | 959        | `thinking`, `summaries[].summary`                                        | Omitido por defecto (opcional, plegado) |
| `tool_use`              | 1.915      | `name`, `input`, `message`, `integration_name`                           | Una línea resumen (`> 🔧 bash_tool`)    |
| `tool_result`           | 1.914      | `name`, `content[]` (text, knowledge, image, local_resource), `is_error` | Omitido (ruido)                         |
| `injected_prompt_block` | 160        | `prompt`, `injection_source`                                             | Omitido (inyección del sistema)         |
| `token_budget`          | 38         | —                                                                        | Omitido                                 |
| `image`                 | 10         | — (sin datos de imagen)                                                  | Marcador `[imagen]`                     |
| `document`              | 5          | —                                                                        | Marcador `[documento]`                  |

Todos los bloques llevan `start_timestamp` y `stop_timestamp` (pueden ser null) y `flags` (siempre null).

Herramientas vistas en `tool_use.name`: `bash_tool`, `Bash`, `Write`, `create_file`, `view`, `Read`, `str_replace`, `web_search`, `artifacts`, `present_files`, `ToolSearch` y varias `mcp__<servidor>__<tool>`. Las conversaciones antiguas guardan el código de los artefactos dentro de `tool_use.input` (`name: "artifacts"`).

## `projects/<uuid>.json`

```ts
type ClaudeProject = {
  uuid: string
  name: string
  description: string
  is_private: boolean
  is_starter_project: boolean
  prompt_template: string // instrucciones del proyecto ("" si no hay)
  created_at: string
  updated_at: string
  creator: { uuid: string; full_name: string } // dato personal: no copiar
  docs: { uuid: string; filename: string; content: string; created_at: string }[] // conocimiento del proyecto, en texto
}
```

`docs[].filename` no siempre tiene extensión: puede ser un título libre.

## `memories/<uuid>.json`

```ts
type ClaudeMemories = {
  account_uuid: string
  conversations_memory: string // Markdown: la memoria global de Claude sobre el usuario
  project_memories: Record<string /* project uuid */, string>
  memory_files: { path: string; content: string; updated_at: string }[] // .md con carpetas
}
```

## `frames` (artefactos)

`artifact.json`: `{ id, kind: 'artifact' | 'page', visibility, versions[{ id, title, description?, created_at }], owner_account, updated_at, active_version }`. El contenido está en `versions/<id>.html` o en una carpeta `versions/<id>/` con varios ficheros.
