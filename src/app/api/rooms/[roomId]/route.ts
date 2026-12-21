import { NextResponse } from 'next/server'
import { createServerSupabaseClient, isSupabaseServerConfigured } from '@/lib/supabase/server'
import type { ModuleId, StudyMember, StudyRoomData } from '@/lib/types'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(
  _request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  const { roomId } = await context.params
  if (!UUID_RE.test(roomId)) {
    return NextResponse.json({ error: 'Invalid room ID.' }, { status: 400 })
  }
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ error: 'Supabase not configured.' }, { status: 503 })
  }

  try {
    const supabase = await createServerSupabaseClient()
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser()
    if (authErr || !user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
    }

    // RLS enforces membership on every query below
    const { data: room, error: roomErr } = await supabase
      .from('rooms')
      .select('id, name, description, enabled_modules, invite_expires_at')
      .eq('id', roomId)
      .maybeSingle()

    if (roomErr || !room) {
      return NextResponse.json({ error: 'Room not found or access denied.' }, { status: 404 })
    }

    const [membersRes, playlistsRes, goalsRes, messagesRes, streaksRes, badgesRes] =
      await Promise.all([
        supabase
          .from('room_members')
          .select('user_id, role, profiles(id, display_name, avatar_color)')
          .eq('room_id', roomId),
        supabase
          .from('playlists')
          .select('id, youtube_playlist_id, title, channel_title, playlist_items(id, youtube_video_id, position, title, duration_sec, thumbnail_url)')
          .eq('room_id', roomId)
          .order('created_at', { ascending: false }),
        supabase
          .from('goals')
          .select('id, title, target_count, unit, due_date, goal_progress(user_id, current_count)')
          .eq('room_id', roomId)
          .order('created_at', { ascending: false }),
        supabase
          .from('messages')
          .select('id, user_id, kind, content, created_at')
          .eq('room_id', roomId)
          .order('created_at', { ascending: true })
          .limit(100),
        supabase
          .from('streaks')
          .select('user_id, current_streak, longest_streak')
          .eq('room_id', roomId),
        supabase
          .from('badges')
          .select('user_id, badge_key')
          .eq('room_id', roomId),
      ])

    const memberRows = membersRes.data ?? []
    const memberIds = memberRows.map((m) => m.user_id)

    const [extProfilesRes, statsRes] = await Promise.all([
      memberIds.length
        ? supabase.from('external_profiles').select('user_id, platform, handle').in('user_id', memberIds)
        : Promise.resolve({ data: [] }),
      memberIds.length
        ? supabase
            .from('coding_stats_snapshots')
            .select('user_id, platform, total_solved, easy_solved, medium_solved, hard_solved, rating, streak_days, fetched_at')
            .in('user_id', memberIds)
            .order('fetched_at', { ascending: false })
        : Promise.resolve({ data: [] }),
    ])

    const itemIds = (playlistsRes.data ?? []).flatMap((p) =>
      (p.playlist_items ?? []).map((i: { id: string }) => i.id)
    )
    const videoProgressRes = itemIds.length
      ? await supabase
          .from('video_progress')
          .select('playlist_item_id, user_id, completed')
          .in('playlist_item_id', itemIds)
          .eq('completed', true)
      : { data: [] }

    const progressMap = new Map<string, string[]>()
    for (const row of videoProgressRes.data ?? []) {
      const list = progressMap.get(row.playlist_item_id) ?? []
      list.push(row.user_id)
      progressMap.set(row.playlist_item_id, list)
    }

    const handleMap = new Map<string, string>()
    for (const ep of extProfilesRes.data ?? []) {
      handleMap.set(`${ep.user_id}:${ep.platform}`, ep.handle)
    }

    const latestStatsMap = new Map<string, NonNullable<typeof statsRes.data>[number]>()
    for (const st of statsRes.data ?? []) {
      const key = `${st.user_id}:${st.platform}`
      if (!latestStatsMap.has(key)) latestStatsMap.set(key, st)
    }

    const streakMap = new Map((streaksRes.data ?? []).map((s) => [s.user_id, s]))
    const badgeMap = new Map<string, string[]>()
    for (const b of badgesRes.data ?? []) {
      const list = badgeMap.get(b.user_id) ?? []
      list.push(b.badge_key)
      badgeMap.set(b.user_id, list)
    }

    const totalGoals = (goalsRes.data ?? []).length
    const members: StudyMember[] = memberRows.map((row) => {
      const profRaw = row.profiles as unknown as
        | { id: string; display_name: string; avatar_color: string }
        | { id: string; display_name: string; avatar_color: string }[]
        | null
      const prof = Array.isArray(profRaw) ? profRaw[0] : profRaw
      const name = prof?.display_name ?? 'Student'
      const initials = name
        .split(/\s+/)
        .map((w) => w[0]?.toUpperCase() ?? '')
        .join('')
        .slice(0, 2) || 'ST'
      const streak = streakMap.get(row.user_id)
      const lcStat = latestStatsMap.get(`${row.user_id}:leetcode`)
      const cfStat = latestStatsMap.get(`${row.user_id}:codeforces`)
      const completedGoalCount = (goalsRes.data ?? []).filter((g) => {
        const gp = (g.goal_progress ?? []).find((x: { user_id: string; current_count: number }) => x.user_id === row.user_id)
        return gp && gp.current_count >= g.target_count
      }).length

      return {
        id: row.user_id,
        displayName: row.user_id === user.id ? `${name} (You)` : name,
        initials,
        avatarColor: prof?.avatar_color ?? '#FF814D',
        role: row.role as StudyMember['role'],
        streakDays: streak?.current_streak ?? 0,
        longestStreak: streak?.longest_streak ?? 0,
        focusMinutesWeek: 0,
        completedGoalCount,
        totalGoalCount: totalGoals,
        badges: badgeMap.get(row.user_id) ?? ['New Member'],
        isFocusing: false,
        coding: {
          leetcode: lcStat
            ? {
                platform: 'leetcode',
                handle: handleMap.get(`${row.user_id}:leetcode`) ?? 'linked',
                totalSolved: lcStat.total_solved,
                easySolved: lcStat.easy_solved,
                mediumSolved: lcStat.medium_solved,
                hardSolved: lcStat.hard_solved,
                rating: lcStat.rating,
                streakDays: lcStat.streak_days,
                fetchedAt: lcStat.fetched_at,
                source: 'cached',
              }
            : undefined,
          codeforces: cfStat
            ? {
                platform: 'codeforces',
                handle: handleMap.get(`${row.user_id}:codeforces`) ?? 'linked',
                totalSolved: cfStat.total_solved,
                easySolved: cfStat.easy_solved,
                mediumSolved: cfStat.medium_solved,
                hardSolved: cfStat.hard_solved,
                rating: cfStat.rating,
                streakDays: cfStat.streak_days,
                fetchedAt: cfStat.fetched_at,
                source: 'cached',
              }
            : undefined,
        },
      }
    })

    const memberById = new Map(members.map((m) => [m.id, m]))

    const payload: StudyRoomData = {
      id: room.id,
      name: room.name,
      description: room.description ?? '',
      inviteCode: 'HASHED-AT-REST',
      inviteExpiresAt: room.invite_expires_at,
      enabledModules: (room.enabled_modules ?? []) as ModuleId[],
      currentUserId: user.id,
      members,
      playlists: (playlistsRes.data ?? []).map((p) => ({
        id: p.id,
        youtubePlaylistId: p.youtube_playlist_id,
        title: p.title,
        channelTitle: p.channel_title ?? '',
        items: ((p.playlist_items ?? []) as Array<{
          id: string
          youtube_video_id: string
          position: number
          title: string
          duration_sec: number
          thumbnail_url: string
        }>)
          .sort((a, b) => a.position - b.position)
          .map((item) => ({
            id: item.id,
            youtubeVideoId: item.youtube_video_id,
            position: item.position,
            title: item.title,
            durationSec: item.duration_sec,
            thumbnailUrl: item.thumbnail_url ?? '',
            completedBy: progressMap.get(item.id) ?? [],
          })),
      })),
      goals: (goalsRes.data ?? []).map((g) => ({
        id: g.id,
        title: g.title,
        targetCount: g.target_count,
        unit: g.unit as StudyRoomData['goals'][number]['unit'],
        dueDate: g.due_date,
        progressByUser: Object.fromEntries(
          ((g.goal_progress ?? []) as Array<{ user_id: string; current_count: number }>).map(
            (gp) => [gp.user_id, gp.current_count]
          )
        ),
      })),
      messages: (messagesRes.data ?? []).map((msg) => {
        const author = memberById.get(msg.user_id)
        return {
          id: msg.id,
          userId: msg.user_id,
          authorName: author?.displayName ?? 'Student',
          authorColor: author?.avatarColor ?? '#FF814D',
          kind: msg.kind as StudyRoomData['messages'][number]['kind'],
          content: msg.content,
          createdAt: msg.created_at,
        }
      }),
    }

    return NextResponse.json({ room: payload })
  } catch {
    return NextResponse.json({ error: 'Unable to load room data.' }, { status: 500 })
  }
}
