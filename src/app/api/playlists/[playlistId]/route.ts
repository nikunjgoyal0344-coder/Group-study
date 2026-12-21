import { NextResponse } from 'next/server'
import { isSameOriginRequest } from '@/lib/security/csrf'
import { requireGuest, UUID_RE } from '@/lib/security/room-auth'

export async function DELETE(
  request: Request,
  context: { params: Promise<{ playlistId: string }> }
) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 })
  }
  const { playlistId } = await context.params
  if (!UUID_RE.test(playlistId)) {
    return NextResponse.json({ error: 'Invalid playlist ID.' }, { status: 400 })
  }

  const g = await requireGuest()
  if (!g.ok) return g.response

  try {
    const { data: playlist } = await g.admin
      .from('playlists')
      .select('id, room_id, added_by')
      .eq('id', playlistId)
      .maybeSingle()

    if (!playlist) {
      return NextResponse.json({ error: 'Playlist not found.' }, { status: 404 })
    }

    const { data: membership } = await g.admin
      .from('room_members')
      .select('role')
      .eq('room_id', playlist.room_id)
      .eq('user_id', g.guest.userId)
      .maybeSingle()

    const isAllowed =
      membership &&
      (playlist.added_by === g.guest.userId ||
        membership.role === 'owner' ||
        membership.role === 'admin')

    if (!isAllowed) {
      return NextResponse.json({ error: 'Not allowed to remove this playlist.' }, { status: 403 })
    }

    const { error } = await g.admin.from('playlists').delete().eq('id', playlistId)
    if (error) {
      return NextResponse.json({ error: 'Could not delete playlist.' }, { status: 500 })
    }
    return NextResponse.json({ deleted: true })
  } catch {
    return NextResponse.json({ error: 'Unable to delete playlist.' }, { status: 500 })
  }
}
