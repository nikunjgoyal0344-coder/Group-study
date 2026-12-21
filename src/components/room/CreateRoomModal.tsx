'use client'

import { useState } from 'react'
import { Check, Copy, Link2, Loader2, Plus, X } from 'lucide-react'
import { MODULE_IDS } from '@/lib/security/validation'
import type { ModuleId } from '@/lib/types'

const MODULE_LABELS: Record<ModuleId, string> = {
  youtube: 'YouTube Checklists',
  chat: 'Group Chat',
  goals: 'Shared Goals',
  compare: 'Peer Comparison',
  leetcode: 'LeetCode & CF',
  pomodoro: 'Pomodoro Timer',
  whiteboard: 'Whiteboard',
  ai: 'AI Study Buddy',
  streaks: 'Streaks & Badges',
}

interface Props {
  open: boolean
  initialModules: ModuleId[]
  userEmail: string | null
  onClose: () => void
  onRequireAuth: () => void
  onRoomCreated: (roomId: string, inviteCode: string) => void
}

export function CreateRoomModal({
  open,
  initialModules,
  userEmail,
  onClose,
  onRequireAuth,
  onRoomCreated,
}: Props) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [modules, setModules] = useState<ModuleId[]>(
    initialModules.length ? initialModules : [...MODULE_IDS]
  )
  const [expiryHours, setExpiryHours] = useState(168)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<{
    id: string
    name: string
    inviteCode: string
  } | null>(null)
  const [copiedLink, setCopiedLink] = useState(false)

  if (!open) return null

  const toggleMod = (id: ModuleId) => {
    setModules((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!userEmail) {
      onClose()
      onRequireAuth()
      return
    }
    if (modules.length === 0) {
      setError('Select at least one tool for your room.')
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          enabledModules: modules,
          inviteExpiresHours: expiryHours,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error ?? 'Could not create room.')
        return
      }
      setCreated({
        id: data.room.id,
        name: data.room.name,
        inviteCode: data.room.inviteCode,
      })
      onRoomCreated(data.room.id, data.room.inviteCode)
    } catch {
      setError('Could not create room right now. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const inviteLink =
    created && typeof window !== 'undefined'
      ? `${window.location.origin}/?invite=${created.inviteCode}`
      : ''

  const copyLink = async () => {
    if (!inviteLink) return
    try {
      await navigator.clipboard.writeText(inviteLink)
      setCopiedLink(true)
      window.setTimeout(() => setCopiedLink(false), 1800)
    } catch {
      // Ignore clipboard failures
    }
  }

  const resetAndClose = () => {
    setCreated(null)
    setName('')
    setDescription('')
    setError(null)
    onClose()
    document.getElementById('workspace')?.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="sf-card max-h-[90vh] w-full max-w-lg space-y-5 overflow-y-auto p-6">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-lg font-bold text-[#F4F6FB]">
            <Plus className="size-5 text-[#38BDF8]" />
            {created ? 'Room Ready!' : 'Create Study Room'}
          </h3>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Close"
            className="sf-focus grid size-8 cursor-pointer place-items-center rounded-lg text-[#9AA4B2] hover:bg-white/10 hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        {created ? (
          <div className="space-y-4">
            <p className="text-sm text-[#9AA4B2]">
              <strong className="text-[#F4F6FB]">{created.name}</strong> is created. Share this invite link with your friends so they can click and join right away:
            </p>
            <div className="flex items-center gap-2 rounded-[12px] border border-[#38BDF8]/35 bg-[#0F1115] p-3">
              <Link2 className="size-4 shrink-0 text-[#38BDF8]" />
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-[#F4F6FB]">
                {inviteLink}
              </span>
              <button
                type="button"
                onClick={copyLink}
                className="sf-focus inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-[#38BDF8] px-3 py-1.5 text-xs font-bold text-[#08121F]"
              >
                {copiedLink ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                {copiedLink ? 'Copied' : 'Copy link'}
              </button>
            </div>
            <p className="font-mono text-xs text-[#9AA4B2]">
              Or share room code: <strong className="text-[#38BDF8]">{created.inviteCode}</strong>
            </p>
            <button
              type="button"
              onClick={resetAndClose}
              className="sf-focus w-full cursor-pointer rounded-[12px] bg-[#38BDF8] py-2.5 text-sm font-bold text-[#08121F] hover:bg-[#0EA5E9]"
            >
              Open my room
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {!userEmail && (
              <p className="rounded-lg border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-3 py-2 text-xs text-[#BAE6FD]">
                You&apos;ll be asked to sign in first so this room is saved to your account.
              </p>
            )}
            <div>
              <label className="mb-1.5 block font-mono text-[10.5px] tracking-wider text-[#9AA4B2] uppercase">
                Room Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={64}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Sem-5 DSA Squad"
                className="sf-focus w-full rounded-[10px] border border-white/15 bg-[#0F1115] px-3.5 py-2.5 text-sm text-[#F4F6FB]"
              />
            </div>

            <div>
              <label className="mb-1.5 block font-mono text-[10.5px] tracking-wider text-[#9AA4B2] uppercase">
                Description (optional)
              </label>
              <input
                type="text"
                maxLength={240}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What are you studying together?"
                className="sf-focus w-full rounded-[10px] border border-white/15 bg-[#0F1115] px-3.5 py-2 text-sm text-[#F4F6FB]"
              />
            </div>

            <div>
              <label className="mb-1.5 block font-mono text-[10.5px] tracking-wider text-[#9AA4B2] uppercase">
                Included Tools
              </label>
              <div className="flex flex-wrap gap-1.5">
                {MODULE_IDS.map((id) => {
                  const active = modules.includes(id)
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => toggleMod(id)}
                      className={`sf-focus cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[#38BDF8] bg-[#38BDF8]/20 text-[#BAE6FD]'
                          : 'border-white/12 bg-[#0F1115] text-[#9AA4B2]'
                      }`}
                    >
                      {MODULE_LABELS[id]}
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block font-mono text-[10.5px] tracking-wider text-[#9AA4B2] uppercase">
                Invite Link Expiry
              </label>
              <select
                value={expiryHours}
                onChange={(e) => setExpiryHours(Number(e.target.value))}
                className="sf-focus w-full rounded-[10px] border border-white/15 bg-[#0F1115] px-3 py-2 text-sm text-[#F4F6FB]"
              >
                <option value={24}>24 hours</option>
                <option value={168}>7 days</option>
                <option value={720}>30 days</option>
              </select>
            </div>

            {error && (
              <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading || name.trim().length < 2}
              className="sf-focus inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-[12px] bg-[#38BDF8] py-2.5 text-sm font-bold text-[#08121F] hover:bg-[#0EA5E9] disabled:opacity-45"
            >
              {loading ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
              Create room &amp; get invite link
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
