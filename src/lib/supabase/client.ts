import { createBrowserClient } from '@supabase/ssr'
import { getSupabasePublicKey, getSupabaseUrl, isSupabaseEnvPresent } from './env'

export function isSupabaseConfigured(): boolean {
  return isSupabaseEnvPresent()
}

export function createClient() {
  const url = getSupabaseUrl()
  const key = getSupabasePublicKey()
  if (!url || !key) {
    throw new Error('Supabase URL or public key is missing.')
  }
  return createBrowserClient(url, key)
}
