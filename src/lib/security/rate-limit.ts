/**
 * Sliding-window rate limiter.
 * Uses Upstash Redis REST API when configured (serverless-safe across instances);
 * falls back cleanly to an in-memory Map in local dev / demo environments.
 */

interface RateLimitResult {
  allowed: boolean
  remaining: number
  resetAt: number
}

const memoryBuckets = new Map<string, { count: number; resetAt: number }>()

function checkMemoryRateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now()
  // Opportunistic cleanup so memory never grows unbounded
  if (memoryBuckets.size > 5000) {
    for (const [k, v] of memoryBuckets.entries()) {
      if (v.resetAt <= now) memoryBuckets.delete(k)
    }
  }
  const entry = memoryBuckets.get(key)
  if (!entry || entry.resetAt <= now) {
    const resetAt = now + windowMs
    memoryBuckets.set(key, { count: 1, resetAt })
    return { allowed: true, remaining: Math.max(0, limit - 1), resetAt }
  }
  entry.count += 1
  return {
    allowed: entry.count <= limit,
    remaining: Math.max(0, limit - entry.count),
    resetAt: entry.resetAt,
  }
}

export async function checkRateLimit(
  key: string,
  limit: number,
  windowSec: number
): Promise<RateLimitResult> {
  const url = process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN

  if (!url || !token) {
    return checkMemoryRateLimit(key, limit, windowSec * 1000)
  }

  try {
    const safeKey = `sf:rl:${key.replace(/[^a-zA-Z0-9:_-]/g, '_').slice(0, 120)}`
    const pipeline = [
      ['INCR', safeKey],
      ['EXPIRE', safeKey, String(windowSec), 'NX'],
      ['TTL', safeKey],
    ]
    const res = await fetch(`${url}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(pipeline),
      cache: 'no-store',
    })
    if (!res.ok) {
      return checkMemoryRateLimit(key, limit, windowSec * 1000)
    }
    const data = (await res.json()) as Array<{ result?: number }>
    const count = Number(data[0]?.result ?? 1)
    const ttl = Math.max(1, Number(data[2]?.result ?? windowSec))
    return {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
      resetAt: Date.now() + ttl * 1000,
    }
  } catch {
    return checkMemoryRateLimit(key, limit, windowSec * 1000)
  }
}

export function getClientIp(request: Request): string {
  const fwd = request.headers.get('x-forwarded-for')
  if (fwd) return fwd.split(',')[0].trim().slice(0, 64)
  const realIp = request.headers.get('x-real-ip')
  if (realIp) return realIp.trim().slice(0, 64)
  return 'local'
}
