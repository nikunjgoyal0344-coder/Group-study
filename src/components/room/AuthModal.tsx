'use client'

import { useState } from 'react'
import { Loader2, LogOut, User, UserCheck, X } from 'lucide-react'
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client'

interface Props {
  open: boolean
  userEmail: string | null
  pendingInviteCode?: string | null
  onClose: () => void
  onAuthChange: (email: string | null) => void
}

export function AuthModal({
  open,
  userEmail,
  pendingInviteCode,
  onClose,
  onAuthChange,
}: Props) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  if (!open) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isSupabaseConfigured()) {
      setMessage({ kind: 'err', text: 'Sign-in is temporarily unavailable. Please try again shortly.' })
      return
    }
    setLoading(true)
    setMessage(null)
    try {
      const supabase = createClient()
      const redirectNext = pendingInviteCode
        ? `/?invite=${encodeURIComponent(pendingInviteCode)}`
        : '/'
      if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(redirectNext)}`,
            data: { display_name: displayName.trim().slice(0, 50) || email.split('@')[0] },
          },
        })
        if (error) {
          setMessage({ kind: 'err', text: error.message })
        } else {
          setMessage({
            kind: 'ok',
            text: 'Check your inbox to verify your email, then sign in.',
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
          onClose()
        }
      }
    } catch {
      setMessage({ kind: 'err', text: 'Something went wrong. Please try again.' })
    } finally {
      setLoading(false)
    }
  }

  const handleGoogle = async () => {
    if (!isSupabaseConfigured()) {
      setMessage({ kind: 'err', text: 'Google sign-in is temporarily unavailable.' })
      return
    }
    setLoading(true)
    try {
      const supabase = createClient()
      const redirectNext = pendingInviteCode
        ? `/?invite=${encodeURIComponent(pendingInviteCode)}`
        : '/'
      await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(redirectNext)}`,
        },
      })
    } catch {
      setMessage({ kind: 'err', text: 'Could not start Google sign-in.' })
      setLoading(false)
    }
  }

  const handleSignOut = async () => {
    if (!isSupabaseConfigured()) return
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
          <h3 className="flex items-center gap-2 text-lg font-bold text-[#F4F6FB]">
            <User className="size-5 text-[#38BDF8]" />
            {userEmail ? 'Your Account' : mode === 'signin' ? 'Sign In' : 'Create Account'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="sf-focus grid size-8 cursor-pointer place-items-center rounded-lg text-[#9AA4B2] hover:bg-white/10 hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        {pendingInviteCode && !userEmail && (
          <p className="rounded-lg border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-3 py-2 text-xs text-[#BAE6FD]">
            Sign in or create an account to automatically join your friend&apos;s room.
          </p>
        )}

        {userEmail ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-[12px] border border-white/10 bg-[#0F1115] p-3.5">
              <UserCheck className="size-5 text-emerald-400" />
              <div className="min-w-0">
                <p className="text-xs text-[#9AA4B2]">Signed in as</p>
                <p className="truncate font-mono text-sm font-bold text-[#F4F6FB]">{userEmail}</p>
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
            <div className="grid grid-cols-2 gap-1.5 rounded-[12px] border border-white/10 bg-[#0F1115] p-1">
              <button
                type="button"
                onClick={() => setMode('signin')}
                className={`cursor-pointer rounded-[8px] py-1.5 text-xs font-bold transition-colors ${
                  mode === 'signin' ? 'bg-[#38BDF8] text-[#08121F]' : 'text-[#9AA4B2]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setMode('signup')}
                className={`cursor-pointer rounded-[8px] py-1.5 text-xs font-bold transition-colors ${
                  mode === 'signup' ? 'bg-[#38BDF8] text-[#08121F]' : 'text-[#9AA4B2]'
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
                  placeholder="Your name"
                  className="sf-focus w-full rounded-[10px] border border-white/15 bg-[#0F1115] px-3 py-2 text-sm text-[#F4F6FB]"
                />
              )}
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@college.edu"
                className="sf-focus w-full rounded-[10px] border border-white/15 bg-[#0F1115] px-3 py-2 text-sm text-[#F4F6FB]"
              />
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 8 characters)"
                className="sf-focus w-full rounded-[10px] border border-white/15 bg-[#0F1115] px-3 py-2 text-sm text-[#F4F6FB]"
              />
              <button
                type="submit"
                disabled={loading}
                className="sf-focus inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[#38BDF8] py-2.5 text-xs font-bold text-[#08121F] hover:bg-[#0EA5E9] disabled:opacity-45"
              >
                {loading && <Loader2 className="size-3.5 animate-spin" />}
                {mode === 'signin' ? 'Sign In' : 'Create Account'}
              </button>
            </form>

            <button
              type="button"
              onClick={handleGoogle}
              disabled={loading}
              className="sf-focus w-full cursor-pointer rounded-[10px] border border-white/15 py-2 text-xs font-semibold text-[#F4F6FB] transition-colors hover:bg-white/10"
            >
              Continue with Google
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
