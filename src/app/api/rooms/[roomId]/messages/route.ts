import { NextResponse } from 'next/server'
import { isSameOriginRequest } from '@/lib/security/csrf'
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit'
import { requireRoomMember } from '@/lib/security/room-auth'
import { roomMessageSchema } from '@/lib/security/validation'

export async function POST(
  request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 })
  }
  const rl = await checkRateLimit(`chat:${getClientIp(request)}`, 40, 60)
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Sending messages too fast. Slow down a moment.' }, { status: 429 })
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
  const parsed = roomMessageSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid message.' },
      { status: 400 }
    )
  }

  const { error } = await auth.admin.from('messages').insert({
    room_id: roomId,
    user_id: auth.guest.userId,
    kind: 'chat',
    content: parsed.data.content,
  })
  if (error) {
    return NextResponse.json({ error: 'Could not send message.' }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}
