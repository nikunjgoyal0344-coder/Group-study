import { NextResponse } from 'next/server'
import { isSameOriginRequest } from '@/lib/security/csrf'
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit'
import {
  parseIsoDurationToSeconds,
  parseYouTubePlaylistId,
  playlistImportSchema,
} from '@/lib/security/validation'
import { createServerSupabaseClient, isSupabaseServerConfigured } from '@/lib/supabase/server'
import { createAdminSupabaseClient, isSupabaseAdminConfigured } from '@/lib/supabase/admin'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function maybePersistPlaylist(
  roomId: string | undefined,
  playlist: {
    youtubePlaylistId: string
    title: string
    channelTitle: string
    items: Array<{
      youtubeVideoId: string
      position: number
      title: string
      durationSec: number
      thumbnailUrl: string
    }>
  }
) {
  if (!roomId || !UUID_RE.test(roomId)) return null
  if (!isSupabaseServerConfigured() || !isSupabaseAdminConfigured()) return null

  const supabase = await createServerSupabaseClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  // Confirm caller belongs to the target room under RLS
  const { data: membership } = await supabase
    .from('room_members')
    .select('user_id')
    .eq('room_id', roomId)
    .eq('user_id', user.id)
    .maybeSingle()
  if (!membership) return null

  const admin = createAdminSupabaseClient()
  const { data: plRow } = await admin
    .from('playlists')
    .upsert(
      {
        room_id: roomId,
        youtube_playlist_id: playlist.youtubePlaylistId,
        title: playlist.title,
        channel_title: playlist.channelTitle,
        added_by: user.id,
      },
      { onConflict: 'room_id,youtube_playlist_id' }
    )
    .select('id')
    .single()

  if (!plRow) return null

  await admin.from('playlist_items').delete().eq('playlist_id', plRow.id)
  if (playlist.items.length > 0) {
    await admin.from('playlist_items').insert(
      playlist.items.map((item) => ({
        playlist_id: plRow.id,
        youtube_video_id: item.youtubeVideoId,
        position: item.position,
        title: item.title,
        duration_sec: item.durationSec,
        thumbnail_url: item.thumbnailUrl,
      }))
    )
  }

  return plRow.id
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 })
  }

  const ip = getClientIp(request)
  const rl = await checkRateLimit(`yt-import:${ip}`, 10, 60)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many playlist imports. Please wait a minute and try again.' },
      { status: 429 }
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }

  const rawRoomId =
    body && typeof body === 'object' && 'roomId' in body && typeof (body as { roomId?: unknown }).roomId === 'string'
      ? (body as { roomId: string }).roomId
      : undefined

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
      { error: 'Enter a valid YouTube playlist URL (youtube.com/playlist?list=...) or playlist ID.' },
      { status: 400 }
    )
  }

  const apiKey = process.env.YOUTUBE_API_KEY
  if (!apiKey) {
    const sample = {
      youtubePlaylistId: playlistId,
      title: `Imported Playlist (${playlistId.slice(0, 12)}...)`,
      channelTitle: 'Demo Channel (connect YOUTUBE_API_KEY for live import)',
      items: [
        {
          youtubeVideoId: 'demoVid01A',
          position: 1,
          title: 'Lecture 01 — Problem Statement & Fundamentals',
          durationSec: 1260,
          thumbnailUrl: '',
        },
        {
          youtubeVideoId: 'demoVid02B',
          position: 2,
          title: 'Lecture 02 — Core Patterns & Dry Run',
          durationSec: 1620,
          thumbnailUrl: '',
        },
        {
          youtubeVideoId: 'demoVid03C',
          position: 3,
          title: 'Lecture 03 — Complexity Analysis & Practice Set',
          durationSec: 1480,
          thumbnailUrl: '',
        },
        {
          youtubeVideoId: 'demoVid04D',
          position: 4,
          title: 'Lecture 04 — Edge Cases & Optimization Tricks',
          durationSec: 1840,
          thumbnailUrl: '',
        },
      ],
    }
    const persistedId = await maybePersistPlaylist(rawRoomId, sample)
    return NextResponse.json({
      source: 'demo',
      persistedId,
      note: 'YOUTUBE_API_KEY is not set in .env.local — returning a sample checklist so you can test the flow immediately.',
      playlist: sample,
    })
  }

  try {
    const metaUrl = new URL('https://www.googleapis.com/youtube/v3/playlists')
    metaUrl.searchParams.set('part', 'snippet')
    metaUrl.searchParams.set('id', playlistId)
    metaUrl.searchParams.set('key', apiKey)

    const metaRes = await fetch(metaUrl.toString(), { cache: 'no-store' })
    if (!metaRes.ok) {
      return NextResponse.json({ error: 'Unable to fetch playlist metadata from YouTube.' }, { status: 502 })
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
      (i) => i.contentDetails?.videoId && i.snippet?.title !== 'Private video' && i.snippet?.title !== 'Deleted video'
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

    const playlist = {
      youtubePlaylistId: playlistId,
      title: (meta.title ?? 'Untitled Playlist').slice(0, 200),
      channelTitle: (meta.channelTitle ?? '').slice(0, 120),
      items: rawItems.map((item, idx) => {
        const vid = item.contentDetails!.videoId!
        return {
          youtubeVideoId: vid,
          position: (item.snippet?.position ?? idx) + 1,
          title: (item.snippet?.title ?? `Video ${idx + 1}`).slice(0, 240),
          durationSec: durationMap.get(vid) ?? 0,
          thumbnailUrl: item.snippet?.thumbnails?.medium?.url ?? item.snippet?.thumbnails?.default?.url ?? '',
        }
      }),
    }

    const persistedId = await maybePersistPlaylist(rawRoomId, playlist)
    return NextResponse.json({ source: 'live', persistedId, playlist })
  } catch {
    return NextResponse.json({ error: 'Unexpected error while contacting YouTube API.' }, { status: 500 })
  }
}
