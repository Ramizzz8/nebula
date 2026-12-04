# Proveedores de IA

Comprobado en la documentación oficial de cada proveedor el 2026-12-04. Nebula
llama a todos **directamente desde el navegador**: ninguna petición pasa por un
servidor de Nebula.

Hay dos adaptadores (`src/features/ai/`):

- **Compatible con OpenAI** (`openaiCompatible.ts`, `fetch` directo). Sirve para
  todos menos Claude.
- **Anthropic nativo** (`anthropic.ts`). Usa el SDK oficial `@anthropic-ai/sdk`,
  que se carga solo si se usa Claude.

Un preset es solo configuración (`presets.ts`).

| Preset | URL base | Clave | Lista de modelos | Precios | Desde el navegador (CORS) |
|---|---|---|---|---|---|
| OpenRouter | `https://openrouter.ai/api/v1` | Sí (`Authorization: Bearer`) | `GET /models` | Sí: `pricing.prompt` / `pricing.completion` en dólares por token | Funciona |
| Ollama | `http://localhost:11434/v1` | No (la ignora) | `GET /v1/models` | Gratis (local) | Por defecto admite `127.0.0.1` y `0.0.0.0`. Para otro origen, añádelo a `OLLAMA_ORIGINS` y reinicia Ollama (en Windows: variable de entorno de usuario, cerrar Ollama desde la bandeja y volver a abrirlo). |
| LM Studio | `http://localhost:1234/v1` | No | `GET /v1/models` | Gratis (local) | Activa «Enable CORS» en los ajustes del servidor. |
| Claude | `https://api.anthropic.com` | Sí | `client.models.list()` | No por API: solo se estiman los tokens | El SDK exige `dangerouslyAllowBrowser: true` y manda la cabecera `anthropic-dangerous-direct-browser-access`. |
| OpenAI | `https://api.openai.com/v1` | Sí | `GET /models` | No por API | Sin comprobar desde el navegador. |
| Gemini | `https://generativelanguage.googleapis.com/v1beta/openai` | Sí (`Bearer`) | `GET /models` | No por API | La documentación no habla de navegador ni CORS. Si falla, usar Gemini a través de OpenRouter. |
| Personalizado | La que pongas | Opcional | `GET /models` | No | Depende del servicio. |

## Diferencias que maneja el adaptador

- **Límite de salida:** OpenAI solo acepta `max_completion_tokens` en sus modelos
  nuevos. Los demás proveedores usan `max_tokens`.
- **Modo JSON** (`response_format: {type: "json_object"}`): solo se pide a OpenAI y
  a Ollama, donde está documentado. Para el resto, el prompt pide JSON y la
  respuesta se lee de forma tolerante: el primer `{…}`, quitando `<think>`.
- **Errores en una respuesta 200:** OpenRouter puede devolver `200` con un
  objeto `error` en el cuerpo o en mitad del streaming. Se tratan como errores.
- **Errores:**

  | Código | Significado |
  |---|---|
  | 401 | La clave no es válida o ha caducado. |
  | 402 | No queda saldo. |
  | 403 | Permisos o moderación. |
  | 404 | Modelo o URL inexistente. |
  | 429 | Límite de peticiones: se reintenta respetando `Retry-After`. |
  | 5xx | Fallo temporal del proveedor: se reintenta. |
  | Fallo de red | Sin conexión o bloqueo por CORS: en el navegador no se pueden distinguir. Con un modelo local, el aviso sugiere comprobar que el programa está abierto y que acepta la web (CORS). |

- **Las claves nunca aparecen en mensajes de error.** Se quitan (`redact`)
  antes de mostrar el detalle del proveedor.

## Pendiente de comprobar

- **Web pública llamando a un modelo local:** si Nebula se publica en un
  dominio, Chrome puede pedir permiso de acceso a la red local (Local Network
  Access) para llamar a `localhost`. Se comprobará en la Fase 9.
- **OpenAI y Gemini desde el navegador:** comprobarlos con una clave real.
