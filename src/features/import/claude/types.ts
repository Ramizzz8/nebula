/**
 * Tipos de la exportación de Claude, tal y como se han visto en una
 * exportación real (ver docs/formatos/claude.md). Los campos que no usamos
 * no se declaran. Todo lo que viene del fichero se trata como no confiable:
 * los parsers comprueban tipos en tiempo de ejecución antes de usarlo.
 */

export type ClaudeCitation = {
  details?: { type?: string; url?: string }
}

export type ClaudeContentBlock = {
  type: string
  text?: string
  citations?: ClaudeCitation[]
  name?: string
}

export type ClaudeAttachment = {
  file_name?: string
  file_type?: string
  extracted_content?: string
}

export type ClaudeFile = { file_name?: string | null }

export type ClaudeMessage = {
  uuid: string
  sender: 'human' | 'assistant' | string
  created_at: string
  content: ClaudeContentBlock[]
  attachments?: ClaudeAttachment[]
  files?: ClaudeFile[]
  parent_message_uuid?: string | null
}

export type ClaudeConversation = {
  uuid: string
  name: string
  summary?: string
  created_at: string
  updated_at: string
  chat_messages: ClaudeMessage[]
}

export type ClaudeProject = {
  uuid: string
  name: string
  description?: string
  is_starter_project?: boolean
  prompt_template?: string
  created_at: string
  updated_at: string
  docs?: { uuid: string; filename: string; content: string; created_at: string }[]
}

export type ClaudeMemories = {
  conversations_memory?: string
  project_memories?: Record<string, string>
  memory_files?: { path: string; content: string; updated_at: string }[]
}

/** Raíz centinela: el primer mensaje de cada conversación cuelga de este id. */
export const ROOT_MESSAGE_UUID = '00000000-0000-4000-8000-000000000000'
