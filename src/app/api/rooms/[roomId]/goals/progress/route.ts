import { NextResponse } from 'next/server'
import { isSameOriginRequest } from '@/lib/security/csrf'
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit'
import { requireRoomMember } from '@/lib/security/room-auth'
import { goalProgressSchema } from '@/lib/security/validation'

export async function POST(
  request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 })
  }
  const rl = await checkRateLimit(`goal-prog:${getClientIp(request)}`, 60, 60)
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
  const parsed = goalProgressSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid progress update.' }, { status: 400 })
  }

  const { data: goal } = await auth.admin
    .from('goals')
    .select('id, title, target_count')
    .eq('id', parsed.data.goalId)
    .eq('room_id', roomId)
    .maybeSingle()

  if (!goal) {
    return NextResponse.json({ error: 'Goal not found in this room.' }, { status: 404 })
  }

  const { data: curRow } = await auth.admin
    .from('goal_progress')
    .select('current_count')
    .eq('goal_id', goal.id)
    .eq('user_id', auth.guest.userId)
    .maybeSingle()

  const cur = curRow?.current_count ?? 0
  const nextVal = Math.max(0, Math.min(goal.target_count, cur + parsed.data.delta))

  const { error } = await auth.admin.from('goal_progress').upsert(
    {
      goal_id: goal.id,
      user_id: auth.guest.userId,
      current_count: nextVal,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'goal_id,user_id' }
  )
  if (error) {
    return NextResponse.json({ error: 'Could not update goal progress.' }, { status: 500 })
  }

  if (cur < goal.target_count && nextVal === goal.target_count) {
    await auth.admin.from('messages').insert({
      room_id: roomId,
      user_id: auth.guest.userId,
      kind: 'milestone',
      content: `completed the goal "${goal.title}"!`,
    })
  }
  return NextResponse.json({ currentCount: nextVal })
}
