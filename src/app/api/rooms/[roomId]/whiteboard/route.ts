import { NextResponse } from 'next/server'
import { isSameOriginRequest } from '@/lib/security/csrf'
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit'
import { requireRoomMember } from '@/lib/security/room-auth'
import { whiteboardSceneSchema } from '@/lib/security/validation'

export async function PUT(
  request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 })
  }
  const rl = await checkRateLimit(`wb:${getClientIp(request)}`, 45, 60)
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
  const parsed = whiteboardSceneSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid whiteboard data.' }, { status: 400 })
  }

  const { error } = await auth.admin.from('whiteboards').upsert(
    {
      room_id: roomId,
      scene_json: { strokes: parsed.data.strokes },
      updated_by: auth.guest.userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'room_id' }
  )
  if (error) {
    return NextResponse.json({ error: 'Could not save whiteboard.' }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}
