import { NextResponse } from 'next/server'
import { isSameOriginRequest } from '@/lib/security/csrf'
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit'
import { generateInviteCode, sha256Hex } from '@/lib/security/crypto'
import { roomCreateSchema } from '@/lib/security/validation'

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 })
  }

  const ip = getClientIp(request)
  const rl = await checkRateLimit(`room-create:${ip}`, 8, 60)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many room creation attempts. Wait a minute.' },
      { status: 429 }
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }

  const parsed = roomCreateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid room data.' },
      { status: 400 }
    )
  }

  const inviteCode = generateInviteCode(8)
  const inviteCodeHash = sha256Hex(inviteCode)
  const expiresAt = new Date(Date.now() + parsed.data.inviteExpiresHours * 3600 * 1000).toISOString()

  return NextResponse.json({
    room: {
      id: `room-${inviteCode.toLowerCase()}`,
      name: parsed.data.name,
      description: parsed.data.description,
      enabledModules: parsed.data.enabledModules,
      inviteCode,
      // Only hash is persisted to DB in production; raw code is shown once to room creator
      inviteCodeHashPreview: inviteCodeHash.slice(0, 12),
      inviteExpiresAt: expiresAt,
    },
  })
}
