import { NextResponse } from 'next/server'
import { isSameOriginRequest } from '@/lib/security/csrf'
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit'
import { requireRoomMember } from '@/lib/security/room-auth'
import {
  parseIsoDurationToSeconds,
  parseYouTubePlaylistId,
  playlistImportSchema,
} from '@/lib/security/validation'

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 })
  }

  const rl = await checkRateLimit(`yt-import:${getClientIp(request)}`, 10, 60)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many playlist imports. Please wait a minute.' },
      { status: 429 }
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }

  const roomId =
    body &&
    typeof body === 'object' &&
    'roomId' in body &&
    typeof (body as { roomId?: unknown }).roomId === 'string'
      ? (body as { roomId: string }).roomId
      : ''

  // Only the room host (owner or admin) can add or refresh YouTube playlists
  const auth = await requireRoomMember(roomId, ['owner', 'admin'])
  if (!auth.ok) return auth.response

  const parsed = playlistImportSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid playlist input.' },
      { status: 400 }
    )
  }

  const playlistId = parseYouTubePlaylistId(parsed.data.urlOrId)
  if (!playlistId) {
    return NextResponse.json(
      { error: 'Enter a valid YouTube playlist URL or playlist ID.' },
      { status: 400 }
    )
  }

  const apiKey = process.env.YOUTUBE_API_KEY
  if (!apiKey) {
    return NextResponse.json(
      { error: 'YouTube playlist importing is unavailable right now.' },
      { status: 503 }
    )
  }

  try {
    const metaUrl = new URL('https://www.googleapis.com/youtube/v3/playlists')
    metaUrl.searchParams.set('part', 'snippet')
    metaUrl.searchParams.set('id', playlistId)
    metaUrl.searchParams.set('key', apiKey)

    const metaRes = await fetch(metaUrl.toString(), { cache: 'no-store' })
    if (!metaRes.ok) {
      return NextResponse.json({ error: 'Could not reach YouTube.' }, { status: 502 })
    }
    const metaData = (await metaRes.json()) as {
      items?: Array<{ snippet?: { title?: string; channelTitle?: string } }>
    }
    const meta = metaData.items?.[0]?.snippet
    if (!meta) {
      return NextResponse.json({ error: 'Playlist not found or is private.' }, { status: 404 })
    }

    const itemsUrl = new URL('https://www.googleapis.com/youtube/v3/playlistItems')
    itemsUrl.searchParams.set('part', 'snippet,contentDetails')
    itemsUrl.searchParams.set('maxResults', '50')
    itemsUrl.searchParams.set('playlistId', playlistId)
    itemsUrl.searchParams.set('key', apiKey)

    const itemsRes = await fetch(itemsUrl.toString(), { cache: 'no-store' })
    if (!itemsRes.ok) {
      return NextResponse.json({ error: 'Failed to load playlist videos.' }, { status: 502 })
    }
    const itemsJson = (await itemsRes.json()) as {
      items?: Array<{
        snippet?: {
          title?: string
          position?: number
          thumbnails?: { medium?: { url?: string }; default?: { url?: string } }
        }
        contentDetails?: { videoId?: string }
      }>
    }

    const rawItems = (itemsJson.items ?? []).filter(
      (i) =>
        i.contentDetails?.videoId &&
        i.snippet?.title !== 'Private video' &&
        i.snippet?.title !== 'Deleted video'
    )

    const videoIds = rawItems.map((i) => i.contentDetails!.videoId!).slice(0, 50)
    const durationMap = new Map<string, number>()

    if (videoIds.length > 0) {
      const vidUrl = new URL('https://www.googleapis.com/youtube/v3/videos')
      vidUrl.searchParams.set('part', 'contentDetails')
      vidUrl.searchParams.set('id', videoIds.join(','))
      vidUrl.searchParams.set('key', apiKey)
      const vidRes = await fetch(vidUrl.toString(), { cache: 'no-store' })
      if (vidRes.ok) {
        const vidJson = (await vidRes.json()) as {
          items?: Array<{ id?: string; contentDetails?: { duration?: string } }>
        }
        for (const v of vidJson.items ?? []) {
          if (v.id && v.contentDetails?.duration) {
            durationMap.set(v.id, parseIsoDurationToSeconds(v.contentDetails.duration))
          }
        }
      }
    }

    const items = rawItems.map((item, idx) => {
      const vid = item.contentDetails!.videoId!
      return {
        youtubeVideoId: vid,
        position: (item.snippet?.position ?? idx) + 1,
        title: (item.snippet?.title ?? `Video ${idx + 1}`).slice(0, 240),
        durationSec: durationMap.get(vid) ?? 0,
        thumbnailUrl:
          item.snippet?.thumbnails?.medium?.url ??
          item.snippet?.thumbnails?.default?.url ??
          '',
      }
    })

    const { data: plRow, error: plErr } = await auth.admin
      .from('playlists')
      .upsert(
        {
          room_id: roomId,
          youtube_playlist_id: playlistId,
          title: (meta.title ?? 'Untitled Playlist').slice(0, 200),
          channel_title: (meta.channelTitle ?? '').slice(0, 120),
          added_by: auth.guest.userId,
        },
        { onConflict: 'room_id,youtube_playlist_id' }
      )
      .select('id, title, channel_title')
      .single()

    if (plErr || !plRow) {
      return NextResponse.json({ error: 'Could not save playlist.' }, { status: 500 })
    }

    if (items.length > 0) {
      const { error: itemsErr } = await auth.admin.from('playlist_items').upsert(
        items.map((item) => ({
          playlist_id: plRow.id,
          youtube_video_id: item.youtubeVideoId,
          position: item.position,
          title: item.title,
          duration_sec: item.durationSec,
          thumbnail_url: item.thumbnailUrl,
        })),
        { onConflict: 'playlist_id,youtube_video_id' }
      )
      if (itemsErr) {
        return NextResponse.json({ error: 'Could not save playlist videos.' }, { status: 500 })
      }
      const keepIds = new Set(items.map((item) => item.youtubeVideoId))
      const { data: existingItems } = await auth.admin
        .from('playlist_items')
        .select('id, youtube_video_id')
        .eq('playlist_id', plRow.id)
      const staleIds = (existingItems ?? [])
        .filter((row) => !keepIds.has(row.youtube_video_id))
        .map((row) => row.id)
      if (staleIds.length > 0) {
        await auth.admin.from('playlist_items').delete().in('id', staleIds)
      }
    } else {
      await auth.admin.from('playlist_items').delete().eq('playlist_id', plRow.id)
    }

    await auth.admin.from('messages').insert({
      room_id: roomId,
      user_id: auth.guest.userId,
      kind: 'milestone',
      content: `added playlist "${plRow.title}" (${items.length} videos).`,
    })

    return NextResponse.json({ playlistId: plRow.id, count: items.length })
  } catch {
    return NextResponse.json({ error: 'Unexpected error importing playlist.' }, { status: 500 })
  }
}
