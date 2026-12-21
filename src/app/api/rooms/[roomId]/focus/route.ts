import { NextResponse } from 'next/server'
import { isSameOriginRequest } from '@/lib/security/csrf'
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit'
import { requireRoomMember } from '@/lib/security/room-auth'
import { focusUpdateSchema } from '@/lib/security/validation'

export async function PATCH(
  request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 })
  }
  const rl = await checkRateLimit(`focus:${getClientIp(request)}`, 30, 60)
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many requests.' }, { status: 429 })
  }
  const { roomId } = await context.params
  const auth = await requireRoomMember(roomId)
  if (!auth.ok) return auth.response

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }
  const parsed = focusUpdateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid timer state.' }, { status: 400 })
  }

  const prev = await auth.admin
    .from('focus_sessions')
    .select('status, mode, duration_sec')
    .eq('room_id', roomId)
    .maybeSingle()

  const { error } = await auth.admin.from('focus_sessions').upsert(
    {
      room_id: roomId,
      host_id: auth.guest.userId,
      mode: parsed.data.mode,
      duration_sec: parsed.data.durationSec,
      remaining_sec: Math.min(parsed.data.remainingSec, parsed.data.durationSec),
      status: parsed.data.status,
      started_at: parsed.data.startedAt,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'room_id' }
  )
  if (error) {
    return NextResponse.json({ error: 'Could not update timer.' }, { status: 500 })
  }

  if (
    prev.data?.status === 'running' &&
    parsed.data.status === 'idle' &&
    parsed.data.remainingSec === parsed.data.durationSec &&
    parsed.data.mode !== 'short_break'
  ) {
    await auth.admin.from('messages').insert({
      room_id: roomId,
      user_id: auth.guest.userId,
      kind: 'milestone',
      content: `finished a ${Math.round(parsed.data.durationSec / 60)}-minute focus sprint!`,
    })
  }
  return NextResponse.json({ ok: true })
}
