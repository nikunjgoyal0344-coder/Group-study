import { NextResponse } from 'next/server'
import { getGuestSession, isGuestSessionConfigured } from '@/lib/security/guest-session'

export async function GET() {
  if (!isGuestSessionConfigured()) {
    return NextResponse.json({ guest: null })
  }
  const guest = await getGuestSession()
  if (!guest) {
    return NextResponse.json({ guest: null })
  }
  return NextResponse.json({
    guest: {
      id: guest.userId,
      displayName: guest.displayName,
      isSignedIn: Boolean(guest.isSignedIn),
    },
  })
}
