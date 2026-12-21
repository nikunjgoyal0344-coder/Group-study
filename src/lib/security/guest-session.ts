import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'
import type { NextResponse } from 'next/server'
import { getSupabaseServiceKey } from '@/lib/supabase/env'

export const GUEST_COOKIE_NAME = 'sf_guest'
const SESSION_TTL_SEC = 60 * 60 * 24 * 90 // 90 days

const AVATAR_PALETTE = [
  '#38BDF8',
  '#60A5FA',
  '#34D399',
  '#22D3EE',
  '#818CF8',
  '#2DD4BF',
]

export interface GuestSession {
  userId: string
  displayName: string
  exp: number
  isSignedIn?: boolean
}

function getSigningKey(): Buffer | null {
  const raw = process.env.GUEST_SESSION_SECRET || getSupabaseServiceKey()
  if (!raw) return null
  return createHash('sha256').update(`sf-guest-v1:${raw}`, 'utf8').digest()
}

export function isGuestSessionConfigured(): boolean {
  return getSigningKey() !== null
}

function sign(encodedPayload: string, key: Buffer): string {
  return createHmac('sha256', key).update(encodedPayload, 'utf8').digest('base64url')
}

export function createGuestToken(session: GuestSession): string | null {
  const key = getSigningKey()
  if (!key) return null
  const encoded = Buffer.from(JSON.stringify(session), 'utf8').toString('base64url')
  const sig = sign(encoded, key)
  return `${encoded}.${sig}`
}

export function verifyGuestToken(token: string | undefined): GuestSession | null {
  if (!token) return null
  const key = getSigningKey()
  if (!key) return null
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [encoded, sig] = parts
  if (!encoded || !sig) return null

  const expected = sign(encoded, key)
  const bufSig = Buffer.from(sig, 'utf8')
  const bufExp = Buffer.from(expected, 'utf8')
  if (bufSig.length !== bufExp.length || !timingSafeEqual(bufSig, bufExp)) {
    return null
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as Partial<GuestSession>
    if (
      typeof parsed.userId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(parsed.userId) ||
      typeof parsed.displayName !== 'string' ||
      parsed.displayName.length < 2 ||
      parsed.displayName.length > 50 ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Math.floor(Date.now() / 1000)
    ) {
      return null
    }
    return {
      userId: parsed.userId,
      displayName: parsed.displayName,
      exp: parsed.exp,
      isSignedIn: parsed.isSignedIn === true,
    }
  } catch {
    return null
  }
}

export async function getGuestSession(): Promise<GuestSession | null> {
  const store = await cookies()
  return verifyGuestToken(store.get(GUEST_COOKIE_NAME)?.value)
}

export function newGuestSession(displayName: string): GuestSession {
  return {
    userId: randomUUID(),
    displayName: displayName.trim().slice(0, 50),
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SEC,
  }
}

export function pickAvatarColor(userId: string): string {
  const sum = [...userId].reduce((acc, ch) => acc + ch.charCodeAt(0), 0)
  return AVATAR_PALETTE[sum % AVATAR_PALETTE.length]
}

export function setGuestSessionCookie(response: NextResponse, session: GuestSession): boolean {
  const token = createGuestToken(session)
  if (!token) return false
  response.cookies.set(GUEST_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL_SEC,
  })
  return true
}

export function clearGuestSessionCookie(response: NextResponse): void {
  response.cookies.set(GUEST_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  })
}
