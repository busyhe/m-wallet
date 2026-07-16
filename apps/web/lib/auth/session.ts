export const AUTH_COOKIE_NAME = 'mw-auth'
export const AUTH_COOKIE_MAX_AGE = 60 * 60 * 24 * 7

interface SessionPayload {
  exp: number
  issuedAt: number
}

function encodeBase64Url(value: string | Uint8Array): string {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/u, '')
}

function decodeBase64Url(value: string): Uint8Array {
  const base64 = value
    .replaceAll('-', '+')
    .replaceAll('_', '/')
    .padEnd(Math.ceil(value.length / 4) * 4, '=')
  const binary = atob(base64)
  return Uint8Array.from(binary, (character) => character.charCodeAt(0))
}

function getSessionSecret(): string | null {
  const configuredSecret = process.env.SESSION_SECRET
  if (configuredSecret && configuredSecret.length >= 32) return configuredSecret

  // Preserve a convenient local-development path without weakening production.
  if (process.env.NODE_ENV !== 'production') return process.env.LOCK_PASSWORD || null
  return null
}

async function importSigningKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify'
  ])
}

export function isAuthenticationDisabled(): boolean {
  return process.env.AUTH_DISABLED === 'true' && process.env.NODE_ENV !== 'production'
}

export function isAuthenticationConfigured(): boolean {
  return Boolean(process.env.LOCK_PASSWORD && getSessionSecret())
}

export async function createSessionToken(now = Date.now()): Promise<string> {
  const secret = getSessionSecret()
  if (!secret) throw new Error('SESSION_SECRET must contain at least 32 characters in production')

  const payload: SessionPayload = {
    issuedAt: now,
    exp: now + AUTH_COOKIE_MAX_AGE * 1000
  }
  const encodedPayload = encodeBase64Url(JSON.stringify(payload))
  const key = await importSigningKey(secret)
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(encodedPayload))
  return `${encodedPayload}.${encodeBase64Url(new Uint8Array(signature))}`
}

export async function verifySessionToken(token: string | undefined, now = Date.now()): Promise<boolean> {
  if (isAuthenticationDisabled()) return true
  if (!token) return false

  const secret = getSessionSecret()
  if (!secret) return false

  const [encodedPayload, encodedSignature, ...extraParts] = token.split('.')
  if (!encodedPayload || !encodedSignature || extraParts.length > 0) return false

  try {
    const key = await importSigningKey(secret)
    const signature = Uint8Array.from(decodeBase64Url(encodedSignature)).buffer
    const validSignature = await crypto.subtle.verify('HMAC', key, signature, new TextEncoder().encode(encodedPayload))
    if (!validSignature) return false

    const payload = JSON.parse(new TextDecoder().decode(decodeBase64Url(encodedPayload))) as Partial<SessionPayload>
    return typeof payload.exp === 'number' && typeof payload.issuedAt === 'number' && payload.exp > now
  } catch {
    return false
  }
}
