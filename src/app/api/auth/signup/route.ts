import { NextResponse } from 'next/server'
import { isSameOriginRequest } from '@/lib/security/csrf'
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit'
import { hashPassword } from '@/lib/security/crypto'
import {
  getGuestSession,
  isGuestSessionConfigured,
  newGuestSession,
  pickAvatarColor,
  setGuestSessionCookie,
} from '@/lib/security/guest-session'
import { authSignupSchema } from '@/lib/security/validation'
import { createAdminSupabaseClient, isSupabaseAdminConfigured } from '@/lib/supabase/admin'

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 })
  }

  const rl = await checkRateLimit(`auth-signup:${getClientIp(request)}`, 6, 3600)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many sign-up attempts. Please try again later.' },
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

  const parsed = authSignupSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid account details.' },
      { status: 400 }
    )
  }

  try {
    const admin = createAdminSupabaseClient()
    const { data: existing } = await admin
      .from('user_accounts')
      .select('user_id')
      .eq('email', parsed.data.email)
      .maybeSingle()

    if (existing) {
      return NextResponse.json(
        { error: 'An account with this email already exists. Try signing in.' },
        { status: 409 }
      )
    }

    // Upgrade existing guest profile in place so all rooms, streaks & progress are kept!
    const currentGuest = await getGuestSession()
    let session = currentGuest && !currentGuest.isSignedIn
      ? { ...currentGuest, displayName: parsed.data.displayName, isSignedIn: true }
      : { ...newGuestSession(parsed.data.displayName), isSignedIn: true }

    if (currentGuest && !currentGuest.isSignedIn) {
      const { data: alreadyLinked } = await admin
        .from('user_accounts')
        .select('user_id')
        .eq('user_id', currentGuest.userId)
        .maybeSingle()
      if (alreadyLinked) {
        session = { ...newGuestSession(parsed.data.displayName), isSignedIn: true }
      }
    }

    const { error: profErr } = await admin.from('profiles').upsert(
      {
        id: session.userId,
        display_name: session.displayName,
        avatar_color: pickAvatarColor(session.userId),
      },
      { onConflict: 'id' }
    )
    if (profErr) {
      return NextResponse.json({ error: 'Could not save your profile.' }, { status: 500 })
    }

    const { error: accErr } = await admin.from('user_accounts').insert({
      user_id: session.userId,
      email: parsed.data.email,
      password_hash: hashPassword(parsed.data.password),
    })
    if (accErr) {
      return NextResponse.json(
        { error: accErr.code === '23505' ? 'Email is already registered.' : 'Could not create account.' },
        { status: accErr.code === '23505' ? 409 : 500 }
      )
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
    return NextResponse.json({ error: 'Unable to create account right now.' }, { status: 500 })
  }
}
