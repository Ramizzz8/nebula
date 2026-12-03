import { describe, expect, it } from 'vitest'
import { claudeMemories, claudeProject, claudeStarterProject } from '../../../test/fixtures/claude'
import { claudeProjectId, parseClaudeProjectsAndMemories } from './memoriesProjects'

describe('proyectos y memorias de Claude', () => {
  const { notes } = parseClaudeProjectsAndMemories(
    [claudeProject(), claudeStarterProject()],
    [claudeMemories()],
  )
  const byPath = new Map(notes.map((n) => [n.path, n]))

  it('crea una nota índice por proyecto con instrucciones, memoria y enlaces a documentos', () => {
    const index = byPath.get('AI Chats/Claude/Proyectos/Tienda online/Tienda online.md')!
    expect(index.kind).toBe('project')
    expect(index.id).toBe(claudeProjectId('proj-1'))
    expect(index.content).toContain('## Instrucciones del proyecto\n\nResponde siempre')
    expect(index.content).toContain(
      '## Memoria del proyecto\n\nEn este proyecto se usa TypeScript.',
    )
    expect(index.content).toContain(
      '- [[AI Chats/Claude/Proyectos/Tienda online/esquema.sql|esquema.sql]]\n' +
        '- [[AI Chats/Claude/Proyectos/Tienda online/Notas de diseño|Notas de diseño]]',
    )
    expect(index.links).toHaveLength(2)
  })

  it('convierte los documentos: código en bloque, texto tal cual', () => {
    expect(byPath.get('AI Chats/Claude/Proyectos/Tienda online/esquema.sql.md')!.content).toBe(
      '```sql\nCREATE TABLE productos (id INT);\n```\n',
    )
    expect(byPath.get('AI Chats/Claude/Proyectos/Tienda online/Notas de diseño.md')!.content).toBe(
      '# Diseño\n\nColores oscuros.\n',
    )
  })

  it('omite los proyectos de ejemplo de Claude', () => {
    expect(notes.some((n) => n.path.includes('Cómo usar Claude'))).toBe(false)
  })

  it('crea la memoria global y respeta las carpetas de los ficheros de memoria', () => {
    expect(byPath.get('AI Chats/Claude/Memoria/Memoria de Claude.md')!.content).toContain(
      'El usuario desarrolla webs.',
    )
    const file = byPath.get('AI Chats/Claude/Memoria/perfil/usuario.md')!
    expect(file.title).toBe('usuario')
    expect(file.content).toBe('Prefiere respuestas cortas.\n')
    expect(byPath.has('AI Chats/Claude/Memoria/MEMORY.md')).toBe(true)
  })

  it('quita la carpeta memories, pone el nombre del proyecto y omite ficheros vacíos', () => {
    expect(
      byPath.get('AI Chats/Claude/Memoria/projects/Tienda online/decisiones.md')!.content,
    ).toBe('Usar Stripe.\n')
    expect(notes.some((n) => n.path.endsWith('/index.md'))).toBe(false)
  })

  it('no duplica la memoria de un proyecto que ya está en su nota', () => {
    expect(notes.some((n) => n.title.startsWith('Memoria de proyecto'))).toBe(false)
  })
})
