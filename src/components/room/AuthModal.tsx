'use client'

import { useState } from 'react'
import { Loader2, LogOut, ShieldCheck, UserCheck, X } from 'lucide-react'
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client'

interface Props {
  open: boolean
  userEmail: string | null
  supabaseMode: 'demo' | 'live'
  onClose: () => void
  onAuthChange: (email: string | null) => void
}

export function AuthModal({ open, userEmail, supabaseMode, onClose, onAuthChange }: Props) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  if (!open) return null

  const liveReady = supabaseMode === 'live' && isSupabaseConfigured()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!liveReady) {
      setMessage({
        kind: 'err',
        text: 'Add your Supabase URL & Anon Key to .env.local and set NEXT_PUBLIC_DEMO_MODE=false first.',
      })
      return
    }
    setLoading(true)
    setMessage(null)
    try {
      const supabase = createClient()
      if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            data: { display_name: displayName.trim().slice(0, 50) || email.split('@')[0] },
          },
        })
        if (error) {
          setMessage({ kind: 'err', text: error.message })
        } else {
          setMessage({
            kind: 'ok',
            text: 'Check your email to verify your account, then sign in.',
          })
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (error) {
          setMessage({ kind: 'err', text: error.message })
        } else {
          onAuthChange(data.user?.email ?? null)
          setMessage({ kind: 'ok', text: 'Signed in successfully.' })
          onClose()
        }
      }
    } catch {
      setMessage({ kind: 'err', text: 'Unable to reach Supabase Auth right now.' })
    } finally {
      setLoading(false)
    }
  }

  const handleGoogle = async () => {
    if (!liveReady) {
      setMessage({
        kind: 'err',
        text: 'Configure Supabase in .env.local and enable Google provider in Supabase Auth.',
      })
      return
    }
    setLoading(true)
    try {
      const supabase = createClient()
      await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/auth/callback` },
      })
    } catch {
      setMessage({ kind: 'err', text: 'Google sign-in failed to start.' })
      setLoading(false)
    }
  }

  const handleSignOut = async () => {
    if (!liveReady) return
    setLoading(true)
    try {
      const supabase = createClient()
      await supabase.auth.signOut()
      onAuthChange(null)
      onClose()
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="sf-card w-full max-w-md space-y-4 p-6">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-lg font-bold text-[#F5F3EF]">
            <ShieldCheck className="size-5 text-[#FF814D]" />
            {userEmail ? 'Your Account' : mode === 'signin' ? 'Sign In to StudyForge' : 'Create Account'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close auth dialog"
            className="sf-focus grid size-8 cursor-pointer place-items-center rounded-lg text-[#AAA7A3] hover:bg-white/10 hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        {!liveReady && (
          <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            Running in <strong>Demo Mode</strong>. Paste your Supabase URL &amp; keys into{' '}
            <code className="font-mono">.env.local</code>, set{' '}
            <code className="font-mono">NEXT_PUBLIC_DEMO_MODE=false</code>, and restart{' '}
            <code className="font-mono">npm run dev</code> to activate live accounts.
          </p>
        )}

        {userEmail ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-[12px] border border-white/10 bg-[#141414] p-3.5">
              <UserCheck className="size-5 text-emerald-400" />
              <div className="min-w-0">
                <p className="text-xs text-[#AAA7A3]">Signed in via Supabase Auth</p>
                <p className="truncate font-mono text-sm font-bold text-[#F5F3EF]">{userEmail}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={loading}
              className="sf-focus inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-red-500/40 bg-red-500/10 py-2.5 text-xs font-bold text-red-300 hover:bg-red-500/20"
            >
              <LogOut className="size-4" />
              Sign out
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-1.5 rounded-[12px] border border-white/10 bg-[#141414] p-1">
              <button
                type="button"
                onClick={() => setMode('signin')}
                className={`cursor-pointer rounded-[8px] py-1.5 text-xs font-bold transition-colors ${
                  mode === 'signin' ? 'bg-[#FF814D] text-[#141414]' : 'text-[#AAA7A3]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setMode('signup')}
                className={`cursor-pointer rounded-[8px] py-1.5 text-xs font-bold transition-colors ${
                  mode === 'signup' ? 'bg-[#FF814D] text-[#141414]' : 'text-[#AAA7A3]'
                }`}
              >
                Sign Up
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              {mode === 'signup' && (
                <input
                  type="text"
                  required
                  maxLength={50}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Display name (shown to friends)"
                  className="sf-focus w-full rounded-[10px] border border-white/15 bg-[#141414] px-3 py-2 text-sm text-[#F5F3EF]"
                />
              )}
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@college.edu"
                className="sf-focus w-full rounded-[10px] border border-white/15 bg-[#141414] px-3 py-2 text-sm text-[#F5F3EF]"
              />
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 8 characters)"
                className="sf-focus w-full rounded-[10px] border border-white/15 bg-[#141414] px-3 py-2 text-sm text-[#F5F3EF]"
              />
              <button
                type="submit"
                disabled={loading}
                className="sf-focus inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[#FF814D] py-2.5 text-xs font-bold text-[#141414] hover:bg-[#F26A33] disabled:opacity-45"
              >
                {loading && <Loader2 className="size-3.5 animate-spin" />}
                {mode === 'signin' ? 'Sign In' : 'Create Account'}
              </button>
            </form>

            <button
              type="button"
              onClick={handleGoogle}
              disabled={loading}
              className="sf-focus w-full cursor-pointer rounded-[10px] border border-white/15 py-2 text-xs font-semibold text-[#F5F3EF] transition-colors hover:bg-white/10"
            >
              Continue with Google OAuth
            </button>

            {message && (
              <p
                className={`rounded-lg border px-3 py-2 text-xs ${
                  message.kind === 'ok'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-red-500/30 bg-red-500/10 text-red-300'
                }`}
              >
                {message.text}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  )
}
