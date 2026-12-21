import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

/** Unambiguous Base32-like alphabet (no 0/O/1/I) for human-friendly room invite codes. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function generateInviteCode(length = 8): string {
  const bytes = randomBytes(length)
  let out = ''
  for (let i = 0; i < length; i += 1) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length]
  }
  return out
}

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex')
}

export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length !== bufB.length) return false
  return timingSafeEqual(bufA, bufB)
}

const SCRYPT_KEYLEN = 64

/** Salted scrypt password hash stored as `<saltHex>:<hashHex>`. */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const derived = scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex')
  return `${salt}:${derived}`
}

/** Constant-time password verification against a stored `<saltHex>:<hashHex>`. */
export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':')
  if (parts.length !== 2) return false
  const [salt, hashHex] = parts
  if (!salt || !hashHex) return false
  try {
    const derived = scryptSync(password, salt, SCRYPT_KEYLEN)
    const expected = Buffer.from(hashHex, 'hex')
    if (derived.length !== expected.length) return false
    return timingSafeEqual(derived, expected)
  } catch {
    return false
  }
}
