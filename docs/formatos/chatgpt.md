# Exportación de ChatGPT

Estructura deducida de una exportación real (diciembre de 2026, ~1000 conversaciones).
OpenAI no publica un esquema oficial: si cambia, hay que volver a revisarla con un
fichero real. Aquí solo hay estructura, nunca contenido.

## Cómo se obtiene

Ajustes → Controles de datos → Exportar datos. Llega un correo con un enlace a **un
único ZIP** (el nombre es un hash + fecha; no se usa para reconocerlo).

## Contenido del ZIP

| Fichero                                                       | Qué es                                                                    | Nebula               |
| ------------------------------------------------------------- | ------------------------------------------------------------------------- | -------------------- |
| `conversations-000.json` … `-NNN`                             | Conversaciones, repartidas en trozos de 100 (`export_manifest` los lista) | **Se importa**       |
| `conversations.json`                                          | Formato antiguo: todo en un fichero, misma forma                          | Se importa           |
| `export_manifest.json`                                        | Lista de ficheros y tamaños                                               | No se usa            |
| `user.json`, `user_settings.json`                             | Datos de cuenta                                                           | **No se leen nunca** |
| `file_*.dat`, `file-*.dat`                                    | Imágenes, audios y adjuntos subidos (binarios, hasta decenas de MB)       | No se descomprimen   |
| `conversation_asset_file_names.json`                          | `id de fichero → nombre original`                                         | No se usa            |
| `library_files.json`                                          | Biblioteca de ficheros del usuario (metadatos)                            | No se usa            |
| `conversation_summaries.json`, `sectioned_conversations.json` | Casi vacíos en la muestra                                                 | No se usa            |
| `codex.json`                                                  | Tareas de Codex                                                           | No se usa            |
| `ads.json`, `index.html`, `sites/`, `THIRD_PARTY_NOTICES.txt` | Visor HTML y otros                                                        | No se usa            |

## Conversación

```text
{
  conversation_id, id            mismo valor (uuid)
  title                          puede ser null
  create_time, update_time       segundos Unix con decimales
  current_node                   id del último nodo de la rama visible
  conversation_template_id       "g-p-…" si es de un proyecto (no hay nombres de proyecto en el ZIP)
  memory_scope, is_archived, default_model_slug, …
  mapping: { <id>: { id, parent, message | null } }
}
```

- `mapping` es un **árbol**: editar o regenerar crea ramas (5 % de las conversaciones).
  La rama que se ve en la web es la que acaba en `current_node`: se sube por `parent`.
  La raíz tiene `message: null`.
- En la muestra solo hay `author.role` `user` y `assistant` (los mensajes `system` y
  `tool` ya vienen filtrados). Se ignora cualquier otro rol.

## Mensaje

`message.content.content_type`:

| Tipo              | Forma                               | Nebula                        |
| ----------------- | ----------------------------------- | ----------------------------- |
| `text`            | `parts: string[]`                   | Texto limpio (ver marcadores) |
| `multimodal_text` | `parts` con strings y objetos       | Ver tabla siguiente           |
| `thoughts`        | Razonamiento interno (`thoughts[]`) | Se omite                      |
| `reasoning_recap` | "Pensó durante X s"                 | Se omite                      |

Objetos dentro de `parts` (`content_type`):

- `image_asset_pointer` → `*[imagen]*` (el fichero está en el `.dat`, no se importa).
- `audio_transcription` → `🎙️ texto` (transcripción del modo voz).
- `audio_asset_pointer`, `real_time_user_audio_video_asset_pointer` → se omiten.

`message.metadata`:

- `attachments[]`: `{ id, name, size, mime_type?, width?, height? }`. Las imágenes (con
  `width`) ya salen como `*[imagen]*`; el resto se lista como `📎 nombre`. El contenido
  del adjunto no viene en el JSON.
- `content_references[]`: citas y tarjetas. Las URLs se sacan de `items[].url`
  (`grouped_webpages`), `sources[].url` (`sources_footnote`) y `url` (`webpage_extended`)
  y se listan en **Fuentes**. No traen posición en el texto.

## Marcadores dentro del texto

ChatGPT mete citas, entidades y widgets en el propio texto con caracteres de uso privado:

```text
U+E200 tipo U+E202 arg U+E202 arg … U+E201      p. ej. cite, entity, url, navlist, video…
U+E200 tipo U+E201                              sin argumentos (p. ej. map)
U+E203 texto citado U+E204 <marcadores> U+E206  resaltado de lo citado
【3†source】                                     formato antiguo
```

Limpieza (`cleanChatGptText`):

- `entity`, `entity_metadata`, `product_entity`: el argumento es un JSON
  `["tipo", "Nombre visible", …]` → se deja el nombre.
- `url`: `[texto visible, referencia]` → se deja el texto.
- Todos los demás tipos → se quitan.
- Las marcas sueltas U+E200–U+E206 y las citas antiguas se borran.

La comprobación con datos reales (`npm run check:real`) falla si queda alguna marca.
