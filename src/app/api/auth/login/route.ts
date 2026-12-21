import { NextResponse } from 'next/server'
import { isSameOriginRequest } from '@/lib/security/csrf'
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit'
import { hashPassword, verifyPassword } from '@/lib/security/crypto'
import {
  isGuestSessionConfigured,
  setGuestSessionCookie,
} from '@/lib/security/guest-session'
import { authLoginSchema } from '@/lib/security/validation'
import { createAdminSupabaseClient, isSupabaseAdminConfigured } from '@/lib/supabase/admin'

const DUMMY_HASH = hashPassword('studyforge-dummy-timing-guard')
const SESSION_TTL_SEC = 60 * 60 * 24 * 90

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 })
  }

  const rl = await checkRateLimit(`auth-login:${getClientIp(request)}`, 10, 60)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many sign-in attempts. Please wait a minute.' },
      { status: 429 }
    )
  }

  if (!isSupabaseAdminConfigured() || !isGuestSessionConfigured()) {
    return NextResponse.json({ error: 'Service is temporarily unavailable.' }, { status: 503 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }

  const parsed = authLoginSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid email or password.' },
      { status: 400 }
    )
  }

  try {
    const admin = createAdminSupabaseClient()
    const { data: account } = await admin
      .from('user_accounts')
      .select('user_id, password_hash')
      .eq('email', parsed.data.email)
      .maybeSingle()

    const passwordOk = verifyPassword(
      parsed.data.password,
      account?.password_hash ?? DUMMY_HASH
    )
    if (!account || !passwordOk) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 })
    }

    const { data: profile } = await admin
      .from('profiles')
      .select('display_name')
      .eq('id', account.user_id)
      .maybeSingle()

    const displayName = profile?.display_name ?? 'Student'
    const session = {
      userId: account.user_id,
      displayName,
      exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SEC,
      isSignedIn: true,
    }

    const response = NextResponse.json({
      guest: {
        id: session.userId,
        displayName: session.displayName,
        isSignedIn: true,
      },
    })
    setGuestSessionCookie(response, session)
    return response
  } catch {
    return NextResponse.json({ error: 'Unable to sign in right now.' }, { status: 500 })
  }
}
