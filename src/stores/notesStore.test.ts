import { beforeEach, describe, expect, it } from 'vitest'
import { conversationToNote } from '../features/import/claude/conversations'
import { parseClaudeProjectsAndMemories } from '../features/import/claude/memoriesProjects'
import { db } from '../lib/db'
import { claudeProject, linearConversation } from '../test/fixtures/claude'
import { useNotesStore } from './notesStore'

const reset = () =>
  useNotesStore.setState({ notes: {}, hydrated: false, selectedId: null, lastImport: null })

describe('persistencia de notas', () => {
  beforeEach(reset)

  it('las notas importadas siguen ahí tras "recargar"', async () => {
    const note = conversationToNote(linearConversation())!
    await useNotesStore.getState().importNotes([note])
    expect(await db.notes.count()).toBe(1)

    reset() // simula recargar la página: el estado en memoria se pierde
    await useNotesStore.getState().load()
    const state = useNotesStore.getState()
    expect(state.hydrated).toBe(true)
    expect(state.notes[note.id]).toEqual(note)
  })

  it('calcula los enlaces entre notas al importar', async () => {
    const { notes } = parseClaudeProjectsAndMemories([claudeProject()], [])
    await useNotesStore.getState().importNotes(notes)
    const index = Object.values(useNotesStore.getState().notes).find((n) => n.kind === 'project')!
    expect(index.links).toHaveLength(2)
  })

  it('"Borrar todos mis datos" vacía el navegador y el estado', async () => {
    await useNotesStore.getState().importNotes([conversationToNote(linearConversation())!])
    await useNotesStore.getState().clearAll()
    expect(await db.notes.count()).toBe(0)
    expect(useNotesStore.getState().notes).toEqual({})
  })
})
