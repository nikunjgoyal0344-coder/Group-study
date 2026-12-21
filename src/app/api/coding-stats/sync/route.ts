import { NextResponse } from 'next/server'
import { isSameOriginRequest } from '@/lib/security/csrf'
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit'
import { codingSyncSchema } from '@/lib/security/validation'

interface CachedStats {
  data: {
    platform: 'leetcode' | 'codeforces'
    handle: string
    totalSolved: number
    easySolved: number
    mediumSolved: number
    hardSolved: number
    rating: number
    streakDays: number
    fetchedAt: string
    source: 'live' | 'cached'
  }
  expiresAt: number
}

const statsCache = new Map<string, CachedStats>()
const CACHE_TTL_MS = 10 * 60 * 1000 // 10 min cache to respect upstream rate limits

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 })
  }

  const ip = getClientIp(request)
  const rl = await checkRateLimit(`coding-sync:${ip}`, 15, 60)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Rate limit exceeded. Sync cooldown is active.' },
      { status: 429 }
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }

  const parsed = codingSyncSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid handle.' },
      { status: 400 }
    )
  }

  const { platform, handle } = parsed.data
  const cacheKey = `${platform}:${handle.toLowerCase()}`
  const hit = statsCache.get(cacheKey)
  if (hit && hit.expiresAt > Date.now()) {
    return NextResponse.json({ stats: { ...hit.data, source: 'cached' } })
  }

  try {
    if (platform === 'codeforces') {
      // Official Codeforces Public API (fixed allowlisted host — SSRF-safe)
      const infoUrl = new URL('https://codeforces.com/api/user.info')
      infoUrl.searchParams.set('handles', handle)
      const infoRes = await fetch(infoUrl.toString(), { cache: 'no-store' })
      if (!infoRes.ok) {
        return NextResponse.json({ error: 'Codeforces user not found or API unavailable.' }, { status: 404 })
      }
      const infoJson = (await infoRes.json()) as {
        status?: string
        result?: Array<{ handle: string; rating?: number; maxRating?: number }>
      }
      const user = infoJson.result?.[0]
      if (!user) {
        return NextResponse.json({ error: 'Codeforces handle not found.' }, { status: 404 })
      }

      // Also count unique accepted problems (capped to last 500 submissions)
      const statusUrl = new URL('https://codeforces.com/api/user.status')
      statusUrl.searchParams.set('handle', handle)
      statusUrl.searchParams.set('from', '1')
      statusUrl.searchParams.set('count', '500')

      let totalSolved = 0
      let easySolved = 0
      let mediumSolved = 0
      let hardSolved = 0

      const statusRes = await fetch(statusUrl.toString(), { cache: 'no-store' })
      if (statusRes.ok) {
        const statusJson = (await statusRes.json()) as {
          result?: Array<{
            verdict?: string
            problem?: { contestId?: number; index?: string; rating?: number }
          }>
        }
        const seen = new Set<string>()
        for (const sub of statusJson.result ?? []) {
          if (sub.verdict !== 'OK' || !sub.problem?.index) continue
          const pid = `${sub.problem.contestId ?? 0}-${sub.problem.index}`
          if (seen.has(pid)) continue
          seen.add(pid)
          totalSolved += 1
          const r = sub.problem.rating ?? 1000
          if (r < 1200) easySolved += 1
          else if (r < 1700) mediumSolved += 1
          else hardSolved += 1
        }
      }

      const payload = {
        platform: 'codeforces' as const,
        handle: user.handle,
        totalSolved,
        easySolved,
        mediumSolved,
        hardSolved,
        rating: user.rating ?? 0,
        streakDays: 0,
        fetchedAt: new Date().toISOString(),
        source: 'live' as const,
      }
      statsCache.set(cacheKey, { data: payload, expiresAt: Date.now() + CACHE_TTL_MS })
      return NextResponse.json({ stats: payload })
    }

    // LeetCode public GraphQL endpoint (fixed allowlisted host; best-effort cached adapter)
    const query = `
      query getUserProfile($username: String!) {
        matchedUser(username: $username) {
          username
          submitStats: submitStatsGlobal {
            acSubmissionNum {
              difficulty
              count
            }
          }
          userCalendar {
            streak
          }
        }
        userContestRanking(username: $username) {
          rating
        }
      }
    `
    const lcRes = await fetch('https://leetcode.com/graphql', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Referer: 'https://leetcode.com',
      },
      body: JSON.stringify({ query, variables: { username: handle } }),
      cache: 'no-store',
    })
    if (!lcRes.ok) {
      return NextResponse.json(
        { error: 'LeetCode upstream rate-limited or unavailable. Try again shortly.' },
        { status: 502 }
      )
    }

    const lcJson = (await lcRes.json()) as {
      data?: {
        matchedUser?: {
          username: string
          submitStats?: { acSubmissionNum?: Array<{ difficulty: string; count: number }> }
          userCalendar?: { streak?: number }
        } | null
        userContestRanking?: { rating?: number } | null
      }
    }

    const matched = lcJson.data?.matchedUser
    if (!matched) {
      return NextResponse.json({ error: `LeetCode handle "${handle}" not found.` }, { status: 404 })
    }

    const buckets = new Map<string, number>()
    for (const row of matched.submitStats?.acSubmissionNum ?? []) {
      buckets.set(row.difficulty, row.count)
    }

    const payload = {
      platform: 'leetcode' as const,
      handle: matched.username,
      totalSolved: buckets.get('All') ?? 0,
      easySolved: buckets.get('Easy') ?? 0,
      mediumSolved: buckets.get('Medium') ?? 0,
      hardSolved: buckets.get('Hard') ?? 0,
      rating: Math.round(lcJson.data?.userContestRanking?.rating ?? 0),
      streakDays: matched.userCalendar?.streak ?? 0,
      fetchedAt: new Date().toISOString(),
      source: 'live' as const,
    }
    statsCache.set(cacheKey, { data: payload, expiresAt: Date.now() + CACHE_TTL_MS })
    return NextResponse.json({ stats: payload })
  } catch {
    return NextResponse.json(
      { error: 'Could not reach coding platform right now.' },
      { status: 502 }
    )
  }
}
