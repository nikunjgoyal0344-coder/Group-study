import { NextResponse } from 'next/server'
import { getGuestSession, isGuestSessionConfigured } from '@/lib/security/guest-session'
import type { GuestSession } from '@/lib/security/guest-session'
import { createAdminSupabaseClient, isSupabaseAdminConfigured } from '@/lib/supabase/admin'

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type RoomAuthOk = {
  ok: true
  guest: GuestSession
  role: 'owner' | 'admin' | 'member'
  admin: ReturnType<typeof createAdminSupabaseClient>
}

export type RoomAuthErr = {
  ok: false
  response: NextResponse
}

export async function requireGuest(): Promise<
  { ok: true; guest: GuestSession; admin: ReturnType<typeof createAdminSupabaseClient> } | RoomAuthErr
> {
  if (!isSupabaseAdminConfigured() || !isGuestSessionConfigured()) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Service is temporarily unavailable.' }, { status: 503 }),
    }
  }
  const guest = await getGuestSession()
  if (!guest) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Join or create a room first.' },
        { status: 401 }
      ),
    }
  }
  return { ok: true, guest, admin: createAdminSupabaseClient() }
}

export async function requireRoomMember(
  roomId: string,
  allowedRoles?: Array<'owner' | 'admin' | 'member'>
): Promise<RoomAuthOk | RoomAuthErr> {
  if (!UUID_RE.test(roomId)) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Invalid room ID.' }, { status: 400 }),
    }
  }
  const g = await requireGuest()
  if (!g.ok) return g

  const { data: membership, error } = await g.admin
    .from('room_members')
    .select('role')
    .eq('room_id', roomId)
    .eq('user_id', g.guest.userId)
    .maybeSingle()

  if (error || !membership) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Room access denied.' }, { status: 403 }),
    }
  }
  const role = membership.role as 'owner' | 'admin' | 'member'
  if (allowedRoles && !allowedRoles.includes(role)) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Only room hosts can do that.' }, { status: 403 }),
    }
  }
  return { ok: true, guest: g.guest, role, admin: g.admin }
}
