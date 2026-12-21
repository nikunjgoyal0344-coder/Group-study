import { NextResponse } from 'next/server'
import { isSameOriginRequest } from '@/lib/security/csrf'
import { clearGuestSessionCookie } from '@/lib/security/guest-session'

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 })
  }
  const response = NextResponse.json({ ok: true })
  clearGuestSessionCookie(response)
  return response
}
