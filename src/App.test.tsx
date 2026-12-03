import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import { useUiStore } from './stores/uiStore'

describe('Layout base', () => {
  beforeEach(() => {
    useUiStore.setState({ sidePanelOpen: false })
  })

  it('muestra la barra superior, el buscador y la vista principal', async () => {
    render(<App />)
    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(screen.getByRole('searchbox', { name: 'Buscar en tu memoria' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Nebula', level: 1 })).toBeInTheDocument()
  })

  it('abre y cierra el panel lateral con el botón de la barra', async () => {
    const user = userEvent.setup()
    render(<App />)
    const toggle = screen.getByRole('button', { name: 'Abrir panel lateral' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()

    await user.click(toggle)
    expect(screen.getByRole('complementary', { name: 'Panel lateral' })).toBeInTheDocument()
    expect(toggle).toHaveAttribute('aria-expanded', 'true')

    await user.click(toggle)
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  })

  it('cierra el panel lateral con Escape', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Abrir panel lateral' }))
    expect(screen.getByRole('complementary')).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  })
})
