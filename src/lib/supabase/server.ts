import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { getSupabasePublicKey, getSupabaseUrl, isSupabaseEnvPresent } from './env'

export function isSupabaseServerConfigured(): boolean {
  return isSupabaseEnvPresent()
}

export async function createServerSupabaseClient() {
  const url = getSupabaseUrl()
  const key = getSupabasePublicKey()
  if (!url || !key) {
    throw new Error('Supabase URL or public key is missing.')
  }
  const cookieStore = await cookies()
  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          )
        } catch {
          // Called from a Server Component — ignored when proxy refreshes cookies
        }
      },
    },
  })
}
