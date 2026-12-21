import { NextResponse } from 'next/server'
import { isSameOriginRequest } from '@/lib/security/csrf'
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit'
import { sha256Hex } from '@/lib/security/crypto'
import {
  getGuestSession,
  isGuestSessionConfigured,
  newGuestSession,
  pickAvatarColor,
  setGuestSessionCookie,
} from '@/lib/security/guest-session'
import { roomJoinSchema } from '@/lib/security/validation'
import { createAdminSupabaseClient, isSupabaseAdminConfigured } from '@/lib/supabase/admin'

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 })
  }

  const rl = await checkRateLimit(`room-join:${getClientIp(request)}`, 10, 60)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many join attempts. Please wait a minute.' },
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

  const parsed = roomJoinSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid room code.' },
      { status: 400 }
    )
  }

  try {
    const existingGuest = await getGuestSession()
    const chosenName = parsed.data.displayName ?? existingGuest?.displayName
    if (!chosenName || chosenName.trim().length < 2) {
      return NextResponse.json(
        { error: 'Please enter your name (at least 2 characters).' },
        { status: 400 }
      )
    }

    const admin = createAdminSupabaseClient()
    const codeHash = sha256Hex(parsed.data.inviteCode)

    const { data: room, error: roomErr } = await admin
      .from('rooms')
      .select('id, name, invite_expires_at')
      .eq('invite_code_hash', codeHash)
      .maybeSingle()

    if (roomErr || !room) {
      return NextResponse.json({ error: 'Room code not found.' }, { status: 404 })
    }

    if (new Date(room.invite_expires_at).getTime() < Date.now()) {
      return NextResponse.json({ error: 'This room code has expired.' }, { status: 410 })
    }

    const guest = existingGuest
      ? { ...existingGuest, displayName: chosenName.trim().slice(0, 50) }
      : newGuestSession(chosenName)

    const { error: profErr } = await admin.from('profiles').upsert(
      {
        id: guest.userId,
        display_name: guest.displayName,
        avatar_color: pickAvatarColor(guest.userId),
      },
      { onConflict: 'id' }
    )
    if (profErr) {
      return NextResponse.json({ error: 'Could not save your profile.' }, { status: 500 })
    }

    // ignoreDuplicates keeps an existing owner/admin from being downgraded to member
    const { error: memErr } = await admin
      .from('room_members')
      .upsert(
        { room_id: room.id, user_id: guest.userId, role: 'member' },
        { onConflict: 'room_id,user_id', ignoreDuplicates: true }
      )
    if (memErr) {
      return NextResponse.json({ error: 'Could not join room.' }, { status: 500 })
    }

    await admin.from('audit_logs').insert({
      room_id: room.id,
      actor_id: guest.userId,
      action: 'ROOM_JOINED',
      details: 'Joined room using invite code',
    })

    const response = NextResponse.json({
      guest: {
        id: guest.userId,
        displayName: guest.displayName,
        isSignedIn: Boolean(guest.isSignedIn),
      },
      room: { id: room.id, name: room.name },
    })
    setGuestSessionCookie(response, guest)
    return response
  } catch {
    return NextResponse.json({ error: 'Unable to join room right now.' }, { status: 500 })
  }
}
