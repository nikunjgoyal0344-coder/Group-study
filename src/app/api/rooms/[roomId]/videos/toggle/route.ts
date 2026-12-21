import { NextResponse } from 'next/server'
import { isSameOriginRequest } from '@/lib/security/csrf'
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit'
import { requireRoomMember } from '@/lib/security/room-auth'
import { videoToggleSchema } from '@/lib/security/validation'

export async function POST(
  request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 })
  }
  const rl = await checkRateLimit(`vid-toggle:${getClientIp(request)}`, 60, 60)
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
  const parsed = videoToggleSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid video update.' }, { status: 400 })
  }

  // Verify the playlist item actually belongs to this room
  const { data: item } = await auth.admin
    .from('playlist_items')
    .select('id, title, playlists!inner(room_id)')
    .eq('id', parsed.data.playlistItemId)
    .eq('playlists.room_id', roomId)
    .maybeSingle()

  if (!item) {
    return NextResponse.json({ error: 'Video not found in this room.' }, { status: 404 })
  }

  const { error } = await auth.admin.from('video_progress').upsert(
    {
      playlist_item_id: item.id,
      user_id: auth.guest.userId,
      completed: parsed.data.completed,
      completed_at: parsed.data.completed ? new Date().toISOString() : null,
    },
    { onConflict: 'playlist_item_id,user_id' }
  )
  if (error) {
    return NextResponse.json({ error: 'Could not update progress.' }, { status: 500 })
  }

  if (parsed.data.completed) {
    await auth.admin.from('messages').insert({
      room_id: roomId,
      user_id: auth.guest.userId,
      kind: 'milestone',
      content: `completed "${item.title}"!`,
    })
  }
  return NextResponse.json({ ok: true })
}
