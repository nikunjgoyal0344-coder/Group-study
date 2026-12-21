import { NextResponse } from 'next/server'
import { isSameOriginRequest } from '@/lib/security/csrf'
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit'
import { sha256Hex } from '@/lib/security/crypto'
import { roomJoinSchema } from '@/lib/security/validation'
import { createServerSupabaseClient, isSupabaseServerConfigured } from '@/lib/supabase/server'
import { createAdminSupabaseClient, isSupabaseAdminConfigured } from '@/lib/supabase/admin'

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 })
  }

  const ip = getClientIp(request)
  const rl = await checkRateLimit(`room-join:${ip}`, 5, 60)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many join attempts. Please wait a minute.' },
      { status: 429 }
    )
  }

  if (!isSupabaseServerConfigured() || !isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: 'Service not configured yet.' }, { status: 503 })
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
      { error: parsed.error.issues[0]?.message ?? 'Invalid invite code.' },
      { status: 400 }
    )
  }

  try {
    const supabase = await createServerSupabaseClient()
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser()
    if (authErr || !user) {
      return NextResponse.json({ error: 'Please sign in to join a room.' }, { status: 401 })
    }

    const admin = createAdminSupabaseClient()
    const codeHash = sha256Hex(parsed.data.inviteCode)

    const { data: room, error: roomErr } = await admin
      .from('rooms')
      .select('id, name, invite_expires_at')
      .eq('invite_code_hash', codeHash)
      .maybeSingle()

    if (roomErr || !room) {
      return NextResponse.json({ error: 'Invite code not found.' }, { status: 404 })
    }

    if (new Date(room.invite_expires_at).getTime() < Date.now()) {
      return NextResponse.json({ error: 'This invite code has expired.' }, { status: 410 })
    }

    await admin.from('profiles').upsert(
      {
        id: user.id,
        display_name:
          (typeof user.user_metadata?.display_name === 'string' &&
            user.user_metadata.display_name.slice(0, 50)) ||
          user.email?.split('@')[0]?.slice(0, 50) ||
          'Student',
      },
      { onConflict: 'id' }
    )

    // ignoreDuplicates keeps an existing owner/admin from being downgraded to member
    await admin
      .from('room_members')
      .upsert(
        { room_id: room.id, user_id: user.id, role: 'member' },
        { onConflict: 'room_id,user_id', ignoreDuplicates: true }
      )

    await admin.from('audit_logs').insert({
      room_id: room.id,
      actor_id: user.id,
      action: 'ROOM_JOINED',
      details: 'Joined room using invite code',
    })

    return NextResponse.json({ room: { id: room.id, name: room.name } })
  } catch {
    return NextResponse.json({ error: 'Unable to join room right now.' }, { status: 500 })
  }
}
