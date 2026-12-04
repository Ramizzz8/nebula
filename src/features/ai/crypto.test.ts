import { describe, expect, it } from 'vitest'
import { decryptSecret, encryptSecret } from './crypto'

describe('cifrado de claves', () => {
  it('cifra y descifra con la contraseña; con otra falla', async () => {
    const enc = await encryptSecret('sk-secreto-de-prueba', 'una contraseña larga')
    expect(JSON.stringify(enc)).not.toContain('secreto')
    expect(await decryptSecret(enc, 'una contraseña larga')).toBe('sk-secreto-de-prueba')
    await expect(decryptSecret(enc, 'otra contraseña')).rejects.toThrow('Contraseña incorrecta.')
  })

  it('cada cifrado usa sal e IV distintos', async () => {
    const a = await encryptSecret('x', 'pw123456')
    const b = await encryptSecret('x', 'pw123456')
    expect(a.salt).not.toBe(b.salt)
    expect(a.data).not.toBe(b.data)
  })
})
