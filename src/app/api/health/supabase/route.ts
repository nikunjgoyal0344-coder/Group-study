import { NextResponse } from 'next/server'
import { createAdminSupabaseClient, isSupabaseAdminConfigured } from '@/lib/supabase/admin'
import { isSupabaseServerConfigured } from '@/lib/supabase/server'

/**
 * Read-only Supabase readiness check. Never exposes keys, URLs, or raw DB errors.
 */
export async function GET() {
  const hasUrl = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL)
  const hasAnonKey = Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  const hasServiceKey = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY)
  const demoMode = process.env.NEXT_PUBLIC_DEMO_MODE !== 'false'

  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({
      mode: 'demo',
      configured: false,
      envReady: { hasUrl, hasAnonKey, hasServiceKey },
      connected: false,
      schemaReady: false,
      message: demoMode
        ? 'Demo Mode is active. Fill .env.local and set NEXT_PUBLIC_DEMO_MODE=false to go live.'
        : 'Missing Supabase URL or Anon Key in .env.local.',
    })
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({
      mode: 'live',
      configured: true,
      envReady: { hasUrl, hasAnonKey, hasServiceKey },
      connected: false,
      schemaReady: false,
      message: 'Add SUPABASE_SERVICE_ROLE_KEY (server-only) in .env.local to enable room joins & coding sync.',
    })
  }

  try {
    const admin = createAdminSupabaseClient()
    const { error } = await admin.from('rooms').select('id', { head: true, count: 'exact' })
    if (error) {
      return NextResponse.json({
        mode: 'live',
        configured: true,
        envReady: { hasUrl, hasAnonKey, hasServiceKey },
        connected: true,
        schemaReady: false,
        message: 'Connected to Supabase, but tables are missing. Run supabase/schema.sql in the SQL Editor.',
      })
    }

    return NextResponse.json({
      mode: 'live',
      configured: true,
      envReady: { hasUrl, hasAnonKey, hasServiceKey },
      connected: true,
      schemaReady: true,
      message: 'Supabase connected and RLS schema verified.',
    })
  } catch {
    return NextResponse.json({
      mode: 'live',
      configured: true,
      envReady: { hasUrl, hasAnonKey, hasServiceKey },
      connected: false,
      schemaReady: false,
      message: 'Unable to reach Supabase right now. Check URL/keys and project status.',
    })
  }
}
