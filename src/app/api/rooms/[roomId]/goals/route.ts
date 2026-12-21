import { NextResponse } from 'next/server'
import { isSameOriginRequest } from '@/lib/security/csrf'
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit'
import { requireRoomMember } from '@/lib/security/room-auth'
import { roomGoalCreateSchema } from '@/lib/security/validation'

export async function POST(
  request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 })
  }
  const rl = await checkRateLimit(`goal-create:${getClientIp(request)}`, 20, 60)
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
  const parsed = roomGoalCreateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid goal.' },
      { status: 400 }
    )
  }

  const { data, error } = await auth.admin
    .from('goals')
    .insert({
      room_id: roomId,
      created_by: auth.guest.userId,
      title: parsed.data.title,
      target_count: parsed.data.targetCount,
      unit: parsed.data.unit,
      due_date: parsed.data.dueDate,
    })
    .select('id')
    .single()

  if (error || !data) {
    return NextResponse.json({ error: 'Could not create goal.' }, { status: 500 })
  }
  return NextResponse.json({ id: data.id })
}
