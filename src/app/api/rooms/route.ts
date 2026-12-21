import { NextResponse } from 'next/server'
import { isSameOriginRequest } from '@/lib/security/csrf'
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit'
import { generateInviteCode, sha256Hex } from '@/lib/security/crypto'
import { roomCreateSchema } from '@/lib/security/validation'
import { createServerSupabaseClient, isSupabaseServerConfigured } from '@/lib/supabase/server'
import { createAdminSupabaseClient, isSupabaseAdminConfigured } from '@/lib/supabase/admin'

export async function GET() {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ mode: 'demo', rooms: [] })
  }

  try {
    const supabase = await createServerSupabaseClient()
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser()
    if (authErr || !user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
    }

    // RLS ensures only rooms this user belongs to are returned
    const { data, error } = await supabase
      .from('rooms')
      .select('id, name, description, enabled_modules, invite_expires_at, created_at')
      .order('created_at', { ascending: false })

    if (error) {
      return NextResponse.json({ error: 'Failed to load rooms.' }, { status: 500 })
    }

    return NextResponse.json({
      mode: 'live',
      rooms: (data ?? []).map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        enabledModules: r.enabled_modules,
        inviteExpiresAt: r.invite_expires_at,
      })),
    })
  } catch {
    return NextResponse.json({ error: 'Unable to fetch rooms.' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 })
  }

  const ip = getClientIp(request)
  const rl = await checkRateLimit(`room-create:${ip}`, 8, 60)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many room creation attempts. Wait a minute.' },
      { status: 429 }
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

  const inviteCode = generateInviteCode(8)
  const inviteCodeHash = sha256Hex(inviteCode)
  const expiresAt = new Date(Date.now() + parsed.data.inviteExpiresHours * 3600 * 1000).toISOString()

  if (!isSupabaseServerConfigured() || !isSupabaseAdminConfigured()) {
    return NextResponse.json({
      mode: 'demo',
      room: {
        id: `room-${inviteCode.toLowerCase()}`,
        name: parsed.data.name,
        description: parsed.data.description,
        enabledModules: parsed.data.enabledModules,
        inviteCode,
        inviteCodeHashPreview: inviteCodeHash.slice(0, 12),
        inviteExpiresAt: expiresAt,
      },
    })
  }

  try {
    const supabase = await createServerSupabaseClient()
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser()
    if (authErr || !user) {
      return NextResponse.json({ error: 'Sign in required to create a room.' }, { status: 401 })
    }

    const admin = createAdminSupabaseClient()

    // Ensure profile exists
    await admin.from('profiles').upsert(
      {
        id: user.id,
        display_name:
          (typeof user.user_metadata?.display_name === 'string' && user.user_metadata.display_name.slice(0, 50)) ||
          user.email?.split('@')[0]?.slice(0, 50) ||
          'Student',
      },
      { onConflict: 'id' }
    )

    const { data: roomRow, error: roomErr } = await admin
      .from('rooms')
      .insert({
        name: parsed.data.name,
        description: parsed.data.description,
        enabled_modules: parsed.data.enabledModules,
        invite_code_hash: inviteCodeHash,
        invite_expires_at: expiresAt,
        created_by: user.id,
      })
      .select('id, name, description, enabled_modules, invite_expires_at')
      .single()

    if (roomErr || !roomRow) {
      return NextResponse.json({ error: 'Could not persist room.' }, { status: 500 })
    }

    await admin.from('room_members').insert({
      room_id: roomRow.id,
      user_id: user.id,
      role: 'owner',
    })

    await admin.from('focus_sessions').upsert({
      room_id: roomRow.id,
      host_id: user.id,
      mode: 'focus',
      duration_sec: 1500,
      remaining_sec: 1500,
      status: 'idle',
    })

    await admin.from('whiteboards').upsert({
      room_id: roomRow.id,
      title: 'Shared Scratchpad',
      scene_json: { strokes: [] },
      updated_by: user.id,
    })

    await admin.from('audit_logs').insert({
      room_id: roomRow.id,
      actor_id: user.id,
      action: 'ROOM_CREATED',
      details: `Created study room "${parsed.data.name}"`,
    })

    return NextResponse.json({
      mode: 'live',
      room: {
        id: roomRow.id,
        name: roomRow.name,
        description: roomRow.description,
        enabledModules: roomRow.enabled_modules,
        inviteCode,
        inviteCodeHashPreview: inviteCodeHash.slice(0, 12),
        inviteExpiresAt: roomRow.invite_expires_at,
      },
    })
  } catch {
    return NextResponse.json({ error: 'Database error while creating room.' }, { status: 500 })
  }
}
