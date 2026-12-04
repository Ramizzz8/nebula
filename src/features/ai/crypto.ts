import type { EncryptedSecret } from './types'

/**
 * Cifrado opcional de las claves con una contraseña del usuario (Web Crypto):
 * PBKDF2-SHA-256 (600.000 iteraciones, la cifra que recomienda OWASP) deriva
 * una clave AES-GCM de 256 bits. La contraseña no se guarda en ningún sitio.
 */
const ITERATIONS = 600_000

const toB64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

async function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  )
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: ITERATIONS, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export async function encryptSecret(secret: string, password: string): Promise<EncryptedSecret> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveKey(password, salt)
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(secret),
  )
  return { salt: toB64(salt), iv: toB64(iv), data: toB64(new Uint8Array(data)) }
}

/** Lanza un error si la contraseña no es la correcta (AES-GCM lo detecta). */
export async function decryptSecret(secret: EncryptedSecret, password: string): Promise<string> {
  const key = await deriveKey(password, fromB64(secret.salt))
  try {
    const data = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromB64(secret.iv) as BufferSource },
      key,
      fromB64(secret.data) as BufferSource,
    )
    return new TextDecoder().decode(data)
  } catch {
    throw new Error('Contraseña incorrecta.')
  }
}
