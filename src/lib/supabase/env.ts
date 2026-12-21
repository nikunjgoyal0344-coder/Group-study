/**
 * Unified Supabase environment resolution.
 * Supports both manual .env.local names and Vercel's native Supabase integration variables.
 * Never exposes secret keys to the client.
 */

export function getSupabaseUrl(): string | undefined {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    undefined
  )
}

export function getSupabasePublicKey(): string | undefined {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    undefined
  )
}

export function getSupabaseServiceKey(): string | undefined {
  if (typeof window !== 'undefined') return undefined
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    undefined
  )
}

export function isSupabaseEnvPresent(): boolean {
  return Boolean(getSupabaseUrl() && getSupabasePublicKey())
}

export function isSupabaseAdminEnvPresent(): boolean {
  return Boolean(
    typeof window === 'undefined' && getSupabaseUrl() && getSupabaseServiceKey()
  )
}
