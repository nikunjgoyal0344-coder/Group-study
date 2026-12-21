import { NextResponse } from 'next/server'
import { isSameOriginRequest } from '@/lib/security/csrf'
import { createServerSupabaseClient, isSupabaseServerConfigured } from '@/lib/supabase/server'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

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
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ error: 'Service not configured.' }, { status: 503 })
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

    // RLS enforces added_by = auth.uid() OR room admin; return row id so silent 0-row deletes surface as 403
    const { data, error } = await supabase
      .from('playlists')
      .delete()
      .eq('id', playlistId)
      .select('id')
      .maybeSingle()
    if (error || !data) {
      return NextResponse.json({ error: 'Not allowed to remove this playlist.' }, { status: 403 })
    }
    return NextResponse.json({ deleted: true })
  } catch {
    return NextResponse.json({ error: 'Unable to delete playlist.' }, { status: 500 })
  }
}
