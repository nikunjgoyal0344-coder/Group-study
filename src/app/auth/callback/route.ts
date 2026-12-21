import { NextResponse } from 'next/server'
import { createServerSupabaseClient, isSupabaseServerConfigured } from '@/lib/supabase/server'

/**
 * Handles Supabase Auth PKCE callback (email confirmation / Google OAuth).
 * Rejects external redirect targets to prevent open-redirect vulnerabilities.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const rawNext = searchParams.get('next') ?? '/'
  const safeNext =
    rawNext.startsWith('/') &&
    !rawNext.startsWith('//') &&
    !rawNext.startsWith('/\\') &&
    !/[\r\n\\]/.test(rawNext)
      ? rawNext
      : '/'

  if (code && isSupabaseServerConfigured()) {
    try {
      const supabase = await createServerSupabaseClient()
      const { error } = await supabase.auth.exchangeCodeForSession(code)
      if (!error) {
        return NextResponse.redirect(`${origin}${safeNext}`)
      }
    } catch {
      return NextResponse.redirect(`${origin}/?auth=error`)
    }
  }

  return NextResponse.redirect(`${origin}/?auth=error`)
}
