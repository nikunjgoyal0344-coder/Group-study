import { NextResponse } from 'next/server'
import { isSameOriginRequest } from '@/lib/security/csrf'
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit'
import { generateInviteCode, sha256Hex } from '@/lib/security/crypto'
import { createServerSupabaseClient, isSupabaseServerConfigured } from '@/lib/supabase/server'
import { createAdminSupabaseClient, isSupabaseAdminConfigured } from '@/lib/supabase/admin'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Rotates a room's expiring invite code (owner/admin only).
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 })
  }
  const { roomId } = await context.params
  if (!UUID_RE.test(roomId)) {
    return NextResponse.json({ error: 'Invalid room ID.' }, { status: 400 })
  }

  const ip = getClientIp(request)
  const rl = await checkRateLimit(`invite-rotate:${ip}`, 5, 60)
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many requests.' }, { status: 429 })
  }

  if (!isSupabaseServerConfigured() || !isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: 'Service not configured.' }, { status: 503 })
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

    const { data: membership } = await supabase
      .from('room_members')
      .select('role')
      .eq('room_id', roomId)
      .eq('user_id', user.id)
      .maybeSingle()

    if (!membership || (membership.role !== 'owner' && membership.role !== 'admin')) {
      return NextResponse.json({ error: 'Only room admins can rotate invite codes.' }, { status: 403 })
    }

    const inviteCode = generateInviteCode(8)
    const inviteExpiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString()

    const admin = createAdminSupabaseClient()
    const { error } = await admin
      .from('rooms')
      .update({
        invite_code_hash: sha256Hex(inviteCode),
        invite_expires_at: inviteExpiresAt,
      })
      .eq('id', roomId)

    if (error) {
      return NextResponse.json({ error: 'Could not rotate invite code.' }, { status: 500 })
    }

    await admin.from('audit_logs').insert({
      room_id: roomId,
      actor_id: user.id,
      action: 'INVITE_ROTATED',
      details: 'Rotated room invite code',
    })

    return NextResponse.json({ inviteCode, inviteExpiresAt })
  } catch {
    return NextResponse.json({ error: 'Unable to rotate invite code.' }, { status: 500 })
  }
}
