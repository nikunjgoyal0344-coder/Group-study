import { NextResponse } from 'next/server'
import { isSameOriginRequest } from '@/lib/security/csrf'
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit'
import { generateInviteCode, sha256Hex } from '@/lib/security/crypto'
import { requireRoomMember } from '@/lib/security/room-auth'

/** Rotates a room's expiring invite code (owner/admin only). */
export async function POST(
  request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 })
  }

  const rl = await checkRateLimit(`invite-rotate:${getClientIp(request)}`, 5, 60)
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many requests.' }, { status: 429 })
  }

  const { roomId } = await context.params
  const auth = await requireRoomMember(roomId, ['owner', 'admin'])
  if (!auth.ok) return auth.response

  try {
    const inviteCode = generateInviteCode(8)
    const inviteExpiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString()

    const { error } = await auth.admin
      .from('rooms')
      .update({
        invite_code_hash: sha256Hex(inviteCode),
        invite_expires_at: inviteExpiresAt,
      })
      .eq('id', roomId)

    if (error) {
      return NextResponse.json({ error: 'Could not rotate invite code.' }, { status: 500 })
    }

    await auth.admin.from('audit_logs').insert({
      room_id: roomId,
      actor_id: auth.guest.userId,
      action: 'INVITE_ROTATED',
      details: 'Rotated room invite code',
    })

    return NextResponse.json({ inviteCode, inviteExpiresAt })
  } catch {
    return NextResponse.json({ error: 'Unable to rotate invite code.' }, { status: 500 })
  }
}
