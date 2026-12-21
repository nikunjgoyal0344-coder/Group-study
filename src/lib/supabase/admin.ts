import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { getSupabaseServiceKey, getSupabaseUrl, isSupabaseAdminEnvPresent } from './env'

/**
 * Server-only Supabase admin client.
 * Use ONLY after verifying the caller's session + room membership in API routes.
 */
export function isSupabaseAdminConfigured(): boolean {
  return isSupabaseAdminEnvPresent()
}

export function createAdminSupabaseClient() {
  if (typeof window !== 'undefined') {
    throw new Error('createAdminSupabaseClient must never run in the browser.')
  }
  const url = getSupabaseUrl()
  const serviceKey = getSupabaseServiceKey()
  if (!url || !serviceKey) {
    throw new Error('Supabase service key or URL is missing.')
  }
  return createSupabaseClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
