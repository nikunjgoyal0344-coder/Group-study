import { NextResponse } from 'next/server'
import { isSameOriginRequest } from '@/lib/security/csrf'
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit'
import { generateInviteCode, sha256Hex } from '@/lib/security/crypto'
import {
  getGuestSession,
  isGuestSessionConfigured,
  newGuestSession,
  pickAvatarColor,
  setGuestSessionCookie,
} from '@/lib/security/guest-session'
import { roomCreateSchema } from '@/lib/security/validation'
import { createAdminSupabaseClient, isSupabaseAdminConfigured } from '@/lib/supabase/admin'

export async function GET() {
  if (!isSupabaseAdminConfigured() || !isGuestSessionConfigured()) {
    return NextResponse.json({ error: 'Service is temporarily unavailable.' }, { status: 503 })
  }

  try {
    const guest = await getGuestSession()
    if (!guest) {
      return NextResponse.json({ rooms: [], guest: null })
    }

    const admin = createAdminSupabaseClient()
    const { data, error } = await admin
      .from('room_members')
      .select('rooms(id, name, description, enabled_modules, invite_expires_at, created_at)')
      .eq('user_id', guest.userId)

    if (error) {
      return NextResponse.json({ error: 'Failed to load rooms.' }, { status: 500 })
    }

    const rooms = (data ?? [])
      .map((row) => {
        const raw = row.rooms as unknown as
          | {
              id: string
              name: string
              description: string
              enabled_modules: string[]
              invite_expires_at: string
              created_at: string
            }
          | Array<{
              id: string
              name: string
              description: string
              enabled_modules: string[]
              invite_expires_at: string
              created_at: string
            }>
          | null
        return Array.isArray(raw) ? raw[0] : raw
      })
      .filter((r): r is NonNullable<typeof r> => Boolean(r))
      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
      .map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        enabledModules: r.enabled_modules,
        inviteExpiresAt: r.invite_expires_at,
      }))

    return NextResponse.json({
      rooms,
      guest: {
        id: guest.userId,
        displayName: guest.displayName,
        isSignedIn: Boolean(guest.isSignedIn),
      },
    })
  } catch {
    return NextResponse.json({ error: 'Unable to fetch rooms.' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 })
  }

  const rl = await checkRateLimit(`room-create:${getClientIp(request)}`, 8, 60)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many room creation attempts. Wait a minute.' },
      { status: 429 }
    )
  }

  if (!isSupabaseAdminConfigured() || !isGuestSessionConfigured()) {
    return NextResponse.json(
      { error: 'Service is temporarily unavailable.' },
      { status: 503 }
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }

  const parsed = roomCreateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid room data.' },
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

    const guest = existingGuest
      ? { ...existingGuest, displayName: chosenName.trim().slice(0, 50) }
      : newGuestSession(chosenName)

    const inviteCode = generateInviteCode(8)
    const inviteCodeHash = sha256Hex(inviteCode)
    const expiresAt = new Date(
      Date.now() + parsed.data.inviteExpiresHours * 3600 * 1000
    ).toISOString()

    const admin = createAdminSupabaseClient()

    const { error: profErr } = await admin.from('profiles').upsert(
      {
        id: guest.userId,
        display_name: guest.displayName,
        avatar_color: pickAvatarColor(guest.userId),
      },
      { onConflict: 'id' }
    )
    if (profErr) {
      return NextResponse.json({ error: 'Could not initialize your profile.' }, { status: 500 })
    }

    const { data: roomRow, error: roomErr } = await admin
      .from('rooms')
      .insert({
        name: parsed.data.name,
        description: parsed.data.description,
        enabled_modules: parsed.data.enabledModules,
        invite_code_hash: inviteCodeHash,
        invite_expires_at: expiresAt,
        created_by: guest.userId,
      })
      .select('id, name, description, enabled_modules, invite_expires_at')
      .single()

    if (roomErr || !roomRow) {
      return NextResponse.json({ error: 'Could not create room.' }, { status: 500 })
    }

    const { error: memberErr } = await admin.from('room_members').insert({
      room_id: roomRow.id,
      user_id: guest.userId,
      role: 'owner',
    })
    if (memberErr) {
      await admin.from('rooms').delete().eq('id', roomRow.id)
      return NextResponse.json({ error: 'Could not create room.' }, { status: 500 })
    }

    await Promise.all([
      admin.from('focus_sessions').upsert({
        room_id: roomRow.id,
        host_id: guest.userId,
        mode: 'focus',
        duration_sec: 1500,
        remaining_sec: 1500,
        status: 'idle',
      }),
      admin.from('whiteboards').upsert({
        room_id: roomRow.id,
        title: 'Shared Scratchpad',
        scene_json: { strokes: [] },
        updated_by: guest.userId,
      }),
      admin.from('audit_logs').insert({
        room_id: roomRow.id,
        actor_id: guest.userId,
        action: 'ROOM_CREATED',
        details: `Created study room "${parsed.data.name}"`,
      }),
    ])

    const response = NextResponse.json({
      guest: {
        id: guest.userId,
        displayName: guest.displayName,
        isSignedIn: Boolean(guest.isSignedIn),
      },
      room: {
        id: roomRow.id,
        name: roomRow.name,
        description: roomRow.description,
        enabledModules: roomRow.enabled_modules,
        inviteCode,
        inviteExpiresAt: roomRow.invite_expires_at,
      },
    })
    setGuestSessionCookie(response, guest)
    return response
  } catch {
    return NextResponse.json({ error: 'Unable to create room right now.' }, { status: 500 })
  }
}
