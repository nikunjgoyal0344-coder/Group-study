'use client'

import { useState } from 'react'
import { BookmarkCheck, Loader2, LogOut, User, X } from 'lucide-react'

export interface AccountGuest {
  id: string
  displayName: string
  isSignedIn?: boolean
}

interface Props {
  open: boolean
  guest: AccountGuest | null
  onClose: () => void
  onAuthenticated: (guest: AccountGuest) => void
  onSignedOut: () => void
}

export function OptionalAuthModal({
  open,
  guest,
  onClose,
  onAuthenticated,
  onSignedOut,
}: Props) {
  const [mode, setMode] = useState<'signin' | 'signup'>(
    guest && !guest.isSignedIn ? 'signup' : 'signin'
  )
  const [displayName, setDisplayName] = useState(guest?.displayName ?? '')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  if (!open) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setMessage(null)
    try {
      const endpoint = mode === 'signup' ? '/api/auth/signup' : '/api/auth/login'
      const body =
        mode === 'signup'
          ? { displayName: displayName.trim(), email: email.trim(), password }
          : { email: email.trim(), password }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (!res.ok) {
        setMessage({ kind: 'err', text: data.error ?? 'Something went wrong.' })
        return
      }
      onAuthenticated(data.guest)
      setEmail('')
      setPassword('')
      setMessage(null)
      onClose()
    } catch {
      setMessage({ kind: 'err', text: 'Could not reach the server. Please try again.' })
    } finally {
      setLoading(false)
    }
  }

  const handleLogout = async () => {
    setLoading(true)
    try {
      await fetch('/api/auth/logout', { method: 'POST' })
      onSignedOut()
      onClose()
    } finally {
      setLoading(false)
    }
  }

  const signedIn = Boolean(guest?.isSignedIn)

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="sf-card w-full max-w-md space-y-4 p-6">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-lg font-bold text-[#F4F6FB]">
            {signedIn ? (
              <BookmarkCheck className="size-5 text-[#38BDF8]" />
            ) : (
              <User className="size-5 text-[#38BDF8]" />
            )}
            {signedIn ? 'Saved Account' : mode === 'signin' ? 'Sign In' : 'Save Your Progress'}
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

        {signedIn && guest ? (
          <div className="space-y-4">
            <div className="rounded-[12px] border border-white/10 bg-black p-4">
              <p className="text-xs text-[#9AA4B2]">Signed in as</p>
              <p className="mt-0.5 text-base font-bold text-[#F4F6FB]">{guest.displayName}</p>
              <p className="mt-2 text-xs text-[#9AA4B2]">
                All your rooms, lecture checklists, goals, streaks, and coding stats are saved and available whenever you sign back in.
              </p>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleLogout()}
              className="sf-focus inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-red-500/40 bg-red-500/10 py-2.5 text-xs font-bold text-red-300 hover:bg-red-500/20"
            >
              {loading ? <Loader2 className="size-3.5 animate-spin" /> : <LogOut className="size-4" />}
              Sign out
            </button>
          </div>
        ) : (
          <>
            <p className="text-xs text-[#9AA4B2]">
              Optional — you can keep joining rooms with just a code, or sign in to save your rooms and progress across devices.
              {guest && !guest.isSignedIn ? ' Creating an account keeps all your current rooms and progress.' : ''}
            </p>

            <div className="grid grid-cols-2 gap-1.5 rounded-[12px] border border-white/10 bg-black p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('signin')
                  setMessage(null)
                }}
                className={`cursor-pointer rounded-[8px] py-1.5 text-xs font-bold transition-colors ${
                  mode === 'signin' ? 'bg-[#38BDF8] text-[#08121F]' : 'text-[#9AA4B2]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup')
                  setMessage(null)
                }}
                className={`cursor-pointer rounded-[8px] py-1.5 text-xs font-bold transition-colors ${
                  mode === 'signup' ? 'bg-[#38BDF8] text-[#08121F]' : 'text-[#9AA4B2]'
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              {mode === 'signup' && (
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={50}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your name"
                  className="sf-focus w-full rounded-[10px] border border-white/15 bg-black px-3.5 py-2.5 text-sm text-[#F4F6FB]"
                />
              )}
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@college.edu"
                className="sf-focus w-full rounded-[10px] border border-white/15 bg-black px-3.5 py-2.5 text-sm text-[#F4F6FB]"
              />
              <input
                type="password"
                required
                minLength={mode === 'signup' ? 8 : 1}
                maxLength={128}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'signup' ? 'Password (min 8 characters)' : 'Password'}
                className="sf-focus w-full rounded-[10px] border border-white/15 bg-black px-3.5 py-2.5 text-sm text-[#F4F6FB]"
              />
              <button
                type="submit"
                disabled={loading}
                className="sf-focus inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[#38BDF8] py-2.5 text-sm font-bold text-[#08121F] hover:bg-[#0EA5E9] disabled:opacity-45"
              >
                {loading && <Loader2 className="size-4 animate-spin" />}
                {mode === 'signin' ? 'Sign In' : 'Create Account & Save'}
              </button>
            </form>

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
