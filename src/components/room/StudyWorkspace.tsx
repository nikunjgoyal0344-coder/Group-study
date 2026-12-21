'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import confetti from 'canvas-confetti'
import {
  Award,
  BarChart3,
  Check,
  Copy,
  Flame,
  Link2,
  ListChecks,
  Loader2,
  MessageSquare,
  PenTool,
  Plus,
  RefreshCw,
  Timer,
  Users,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import type {
  CodingStats,
  ModuleId,
  SharedGoal,
  StudyRoomData,
  WhiteboardStroke,
} from '@/lib/types'
import { ScrollReveal } from '@/components/ui/scroll-effects'
import { CreateRoomModal } from './CreateRoomModal'
import { OptionalAuthModal } from './OptionalAuthModal'
import type { AccountGuest } from './OptionalAuthModal'
import { YouTubeChecklistPanel } from './YouTubeChecklistPanel'
import { ComparisonPanel } from './ComparisonPanel'
import { ChatAndGoalsPanel } from './ChatAndGoalsPanel'
import { PomodoroAndBuddyPanel } from './PomodoroAndBuddyPanel'
import type { FocusSessionState } from './PomodoroAndBuddyPanel'
import { WhiteboardPanel } from './WhiteboardPanel'

export type WorkspaceTab = 'checklist' | 'compare' | 'chat' | 'focus' | 'whiteboard'

interface RoomListItem {
  id: string
  name: string
  description: string
  enabledModules: ModuleId[]
}

const DEFAULT_FOCUS: FocusSessionState = {
  mode: 'focus',
  durationSec: 1500,
  remainingSec: 1500,
  status: 'idle',
  startedAt: null,
}

const POLL_INTERVAL_MS = 4000

interface Props {
  initialModules: ModuleId[]
  searchFilter: string
  showCreateModal: boolean
  showJoinModal: boolean
  showAuthModal: boolean
  pendingInviteCode: string | null
  onCloseCreateModal: () => void
  onCloseJoinModal: () => void
  onCloseAuthModal: () => void
  onOpenCreateModal: () => void
  onOpenJoinModal: () => void
  onOpenAuthModal: () => void
  onAccountChange: (label: string | null, signedIn: boolean) => void
  onClearPendingInvite: () => void
  onFocusStateChange: (running: boolean) => void
}

export function StudyWorkspace({
  initialModules,
  searchFilter,
  showCreateModal,
  showJoinModal,
  showAuthModal,
  pendingInviteCode,
  onCloseCreateModal,
  onCloseJoinModal,
  onCloseAuthModal,
  onOpenCreateModal,
  onOpenJoinModal,
  onOpenAuthModal,
  onAccountChange,
  onClearPendingInvite,
  onFocusStateChange,
}: Props) {
  const [guest, setGuest] = useState<AccountGuest | null>(null)
  const [room, setRoom] = useState<StudyRoomData | null>(null)
  const [roomList, setRoomList] = useState<RoomListItem[]>([])
  const [tab, setTab] = useState<WorkspaceTab>('checklist')
  const [latestInviteCode, setLatestInviteCode] = useState<string | null>(null)
  const [copiedKind, setCopiedKind] = useState<'link' | 'code' | null>(null)
  const [joinName, setJoinName] = useState('')
  const [joinInput, setJoinInput] = useState('')
  const [joinLoading, setJoinLoading] = useState(false)
  const [joinMsg, setJoinMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const [focusSession, setFocusSession] = useState<FocusSessionState>(DEFAULT_FOCUS)
  const [strokes, setStrokes] = useState<WhiteboardStroke[]>([])
  const [onlineFocusingIds, setOnlineFocusingIds] = useState<string[]>([])
  const lastLocalWriteRef = useRef(0)
  const autoJoinedCodeRef = useRef<string | null>(null)

  const me = room?.members.find((m) => m.id === room.currentUserId)

  const loadRoomSnapshot = useCallback(async (roomId: string, isPoll = false) => {
    if (isPoll && Date.now() - lastLocalWriteRef.current < 1500) return
    const res = await fetch(`/api/rooms/${roomId}`, { cache: 'no-store' })
    if (!res.ok) return
    const data = await res.json()
    if (data.room) {
      setRoom(data.room)
      if (data.focusSession) setFocusSession(data.focusSession)
      if (Array.isArray(data.strokes)) setStrokes(data.strokes)
      if (Array.isArray(data.focusingIds)) setOnlineFocusingIds(data.focusingIds)
    }
  }, [])

  const loadMyRooms = useCallback(
    async (preferRoomId?: string) => {
      const res = await fetch('/api/rooms', { cache: 'no-store' })
      if (!res.ok) return
      const data = await res.json()
      if (data.guest) {
        setGuest(data.guest)
        setJoinName((cur) => cur || data.guest.displayName)
        onAccountChange(data.guest.displayName, Boolean(data.guest.isSignedIn))
      }
      const list = (data.rooms ?? []) as RoomListItem[]
      setRoomList(list)
      if (list.length > 0) {
        const targetId =
          preferRoomId && list.some((r) => r.id === preferRoomId) ? preferRoomId : list[0].id
        await loadRoomSnapshot(targetId)
      } else {
        setRoom(null)
      }
    },
    [loadRoomSnapshot, onAccountChange]
  )

  const joinByCode = useCallback(
    async (rawCode: string, displayNameOverride?: string) => {
      const m = rawCode.match(/invite=([A-Z2-9]{6,12})/i)
      const clean = (m ? m[1] : rawCode).trim().toUpperCase()
      if (!/^[A-Z2-9]{6,12}$/.test(clean)) {
        setJoinMsg({ kind: 'err', text: 'Enter a valid room code or invite link.' })
        return false
      }
      const chosenName = (displayNameOverride ?? joinName).trim()
      if (!guest && chosenName.length < 2) {
        setJoinMsg({ kind: 'err', text: 'Enter your name (at least 2 characters).' })
        return false
      }
      setJoinLoading(true)
      setJoinMsg(null)
      try {
        const res = await fetch('/api/rooms/join', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            inviteCode: clean,
            ...(chosenName.length >= 2 ? { displayName: chosenName } : {}),
          }),
        })
        const data = await res.json()
        if (!res.ok) {
          setJoinMsg({ kind: 'err', text: data.error ?? 'Could not join room.' })
          return false
        }
        if (data.guest) {
          setGuest(data.guest)
          setJoinName(data.guest.displayName)
          onAccountChange(data.guest.displayName, Boolean(data.guest.isSignedIn))
        }
        setJoinMsg({ kind: 'ok', text: `Joined "${data.room.name}"!` })
        setJoinInput('')
        onClearPendingInvite()
        await loadMyRooms(data.room.id)
        document.getElementById('workspace')?.scrollIntoView({ behavior: 'smooth' })
        return true
      } catch {
        setJoinMsg({ kind: 'err', text: 'Could not join room right now. Please try again.' })
        return false
      } finally {
        setJoinLoading(false)
      }
    },
    [guest, joinName, loadMyRooms, onClearPendingInvite, onAccountChange]
  )

  // Initial session + rooms bootstrap
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      void fetch('/api/session', { cache: 'no-store' })
        .then((r) => r.json())
        .then((d) => {
          if (d?.guest) {
            setGuest(d.guest)
            setJoinName(d.guest.displayName)
            onAccountChange(d.guest.displayName, Boolean(d.guest.isSignedIn))
          }
        })
        .catch(() => {})
      void loadMyRooms()
    })
    return () => cancelAnimationFrame(raf)
  }, [loadMyRooms, onAccountChange])

  // Prefill Join modal when friend clicked host's ?invite=CODE link; auto-join if already named
  useEffect(() => {
    if (!pendingInviteCode) return
    const raf = requestAnimationFrame(() => {
      setJoinInput(pendingInviteCode)
      if (guest && autoJoinedCodeRef.current !== pendingInviteCode) {
        autoJoinedCodeRef.current = pendingInviteCode
        void joinByCode(pendingInviteCode, guest.displayName).then((ok) => {
          if (ok) onCloseJoinModal()
          else onOpenJoinModal()
        })
      }
    })
    return () => cancelAnimationFrame(raf)
  }, [pendingInviteCode, guest, joinByCode, onCloseJoinModal, onOpenJoinModal])

  // Lightweight visibility-aware polling keeps chat, checklists, goals, timer & board synced
  useEffect(() => {
    if (!room?.id) return
    const id = window.setInterval(() => {
      if (document.hidden) return
      void loadRoomSnapshot(room.id, true)
    }, POLL_INTERVAL_MS)
    return () => window.clearInterval(id)
  }, [room?.id, loadRoomSnapshot])

  const fireCelebrate = () => {
    try {
      confetti({
        particleCount: 55,
        spread: 65,
        origin: { y: 0.7 },
        colors: ['#38BDF8', '#7DD3FC', '#F4F6FB', '#34D399'],
      })
    } catch {
      // Optional visual effect
    }
  }

  const handleToggleVideo = useCallback(
    (playlistId: string, itemId: string) => {
      if (!room) return
      lastLocalWriteRef.current = Date.now()
      let nextCompleted = false
      let hitMilestone = false
      setRoom((prev) => {
        if (!prev) return prev
        const playlists = prev.playlists.map((pl) => {
          if (pl.id !== playlistId) return pl
          return {
            ...pl,
            items: pl.items.map((item) => {
              if (item.id !== itemId) return item
              const has = item.completedBy.includes(prev.currentUserId)
              nextCompleted = !has
              if (!has) hitMilestone = true
              return {
                ...item,
                completedBy: has
                  ? item.completedBy.filter((id) => id !== prev.currentUserId)
                  : [...item.completedBy, prev.currentUserId],
              }
            }),
          }
        })
        return { ...prev, playlists }
      })
      if (hitMilestone) fireCelebrate()

      void fetch(`/api/rooms/${room.id}/videos/toggle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playlistItemId: itemId, completed: nextCompleted }),
      }).then(() => void loadRoomSnapshot(room.id))
    },
    [room, loadRoomSnapshot]
  )

  const handleRemovePlaylist = async (playlistId: string) => {
    if (!room) return
    const res = await fetch(`/api/playlists/${playlistId}`, { method: 'DELETE' })
    if (res.ok) void loadRoomSnapshot(room.id)
  }

  const handleSendMessage = (content: string) => {
    if (!room) return
    const clean = content.trim().slice(0, 1000)
    if (!clean) return
    lastLocalWriteRef.current = Date.now()
    void fetch(`/api/rooms/${room.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: clean }),
    }).then(() => void loadRoomSnapshot(room.id))
  }

  const handleUpdateGoal = (goalId: string, delta: number) => {
    if (!room) return
    lastLocalWriteRef.current = Date.now()
    let hit = false
    setRoom((prev) => {
      if (!prev) return prev
      const goals = prev.goals.map((g) => {
        if (g.id !== goalId) return g
        const cur = g.progressByUser[prev.currentUserId] ?? 0
        const nextVal = Math.max(0, Math.min(g.targetCount, cur + delta))
        if (cur < g.targetCount && nextVal === g.targetCount) hit = true
        return {
          ...g,
          progressByUser: { ...g.progressByUser, [prev.currentUserId]: nextVal },
        }
      })
      return { ...prev, goals }
    })
    if (hit) fireCelebrate()
    void fetch(`/api/rooms/${room.id}/goals/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ goalId, delta }),
    }).then(() => void loadRoomSnapshot(room.id))
  }

  const handleCreateGoal = (g: Omit<SharedGoal, 'id' | 'progressByUser'>) => {
    if (!room) return
    lastLocalWriteRef.current = Date.now()
    void fetch(`/api/rooms/${room.id}/goals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(g),
    }).then(() => void loadRoomSnapshot(room.id))
  }

  const handleUpdateCodingStats = (memberId: string, stats: CodingStats) => {
    setRoom((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        members: prev.members.map((m) =>
          m.id === memberId
            ? { ...m, coding: { ...m.coding, [stats.platform]: stats } }
            : m
        ),
      }
    })
  }

  const handleFocusUpdate = useCallback(
    (next: FocusSessionState) => {
      setFocusSession(next)
      if (!room) return
      lastLocalWriteRef.current = Date.now()
      void fetch(`/api/rooms/${room.id}/focus`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      })
    },
    [room]
  )

  const handleFocusState = useCallback(
    (running: boolean) => {
      onFocusStateChange(running)
    },
    [onFocusStateChange]
  )

  const handleFocusComplete = useCallback(() => {
    fireCelebrate()
  }, [])

  const handleStrokesChange = useCallback(
    (next: WhiteboardStroke[]) => {
      setStrokes(next)
      if (!room) return
      lastLocalWriteRef.current = Date.now()
      void fetch(`/api/rooms/${room.id}/whiteboard`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ strokes: next }),
      })
    },
    [room]
  )

  const copyShare = async (text: string, kind: 'link' | 'code') => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKind(kind)
      window.setTimeout(() => setCopiedKind(null), 1800)
    } catch {
      // Ignore clipboard failure
    }
  }

  const handleRotateInvite = async () => {
    if (!room) return
    const res = await fetch(`/api/rooms/${room.id}/invite`, { method: 'POST' })
    if (!res.ok) return
    const data = await res.json()
    setLatestInviteCode(data.inviteCode)
    const link = `${window.location.origin}/?invite=${data.inviteCode}`
    await copyShare(link, 'link')
  }

  const handleCopyInviteLink = async () => {
    if (!latestInviteCode) {
      await handleRotateInvite()
      return
    }
    const link = `${window.location.origin}/?invite=${latestInviteCode}`
    await copyShare(link, 'link')
  }

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const ok = await joinByCode(joinInput, joinName)
    if (ok) onCloseJoinModal()
  }

  const TABS: Array<{ id: WorkspaceTab; label: string; icon: typeof ListChecks }> = [
    { id: 'checklist', label: 'YouTube Checklists', icon: ListChecks },
    { id: 'compare', label: 'Compare & Coding', icon: BarChart3 },
    { id: 'chat', label: 'Chat & Goals', icon: MessageSquare },
    { id: 'focus', label: 'Pomodoro & Buddy', icon: Timer },
    { id: 'whiteboard', label: 'Whiteboard', icon: PenTool },
  ]

  return (
    <section
      id="workspace"
      className="mx-auto w-full max-w-[1600px] space-y-5 px-5 pt-6 pb-20 sm:px-8 lg:px-14"
    >
      <ScrollReveal>
        {!room ? (
        <div className="sf-card flex flex-col items-center justify-center px-6 py-16 text-center">
          <div className="grid size-14 place-items-center rounded-2xl bg-[#38BDF8]/15 text-[#38BDF8]">
            <Users className="size-7" />
          </div>
          <h2 className="mt-5 text-2xl font-bold tracking-tight text-[#F4F6FB]">
            Create or join your study room
          </h2>
          <p className="mt-2 max-w-md text-sm text-[#9AA4B2]">
            No account or sign-in needed. Create a room to get a shareable link and room code, or enter your friend&apos;s code to jump straight in.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenCreateModal}
              className="sf-focus inline-flex h-11 cursor-pointer items-center gap-2 rounded-[12px] bg-[#38BDF8] px-5 text-sm font-bold text-[#08121F] hover:bg-[#0EA5E9]"
            >
              <Plus className="size-4" strokeWidth={2.5} />
              Create Study Room
            </button>
            <button
              type="button"
              onClick={onOpenJoinModal}
              className="sf-focus inline-flex h-11 cursor-pointer items-center gap-2 rounded-[12px] border border-white/20 px-5 text-sm font-semibold text-[#F4F6FB] hover:bg-white/10"
            >
              <Link2 className="size-4 text-[#38BDF8]" />
              Join with Room Code or Link
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="sf-card flex flex-wrap items-center justify-between gap-4 p-5">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-[#F4F6FB]">{room.name}</h2>
              {room.description && (
                <p className="mt-1 text-xs text-[#9AA4B2]">{room.description}</p>
              )}
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                {roomList.map((rm) => (
                  <button
                    key={rm.id}
                    type="button"
                    onClick={() => {
                      setLatestInviteCode(null)
                      void loadRoomSnapshot(rm.id)
                    }}
                    className={cn(
                      'cursor-pointer rounded-full border px-3 py-0.5 text-[11px] font-medium transition-colors',
                      rm.id === room.id
                        ? 'border-[#38BDF8] bg-[#38BDF8] text-[#08121F]'
                        : 'border-white/15 text-[#9AA4B2] hover:text-white'
                    )}
                  >
                    {rm.name}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={onOpenCreateModal}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-dashed border-[#38BDF8]/50 px-3 py-0.5 text-[11px] font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/10"
                >
                  <Plus className="size-3" />
                  New room
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-2 rounded-[12px] border border-white/10 bg-[#000000] px-3.5 py-2">
                <Flame className="size-4 text-[#38BDF8]" />
                <div>
                  <span className="block font-mono text-xs font-bold text-[#F4F6FB]">
                    {me?.streakDays ?? 0}d streak
                  </span>
                  <span className="block text-[10px] text-[#9AA4B2]">
                    Best: {me?.longestStreak ?? 0}d
                  </span>
                </div>
              </div>

              {!guest?.isSignedIn && (
                <button
                  type="button"
                  onClick={onOpenAuthModal}
                  className="sf-focus inline-flex cursor-pointer items-center gap-1.5 rounded-[12px] border border-white/15 px-3.5 py-2.5 text-xs font-semibold text-[#F4F6FB] hover:bg-white/10"
                >
                  Save progress
                </button>
              )}

              {(me?.role === 'owner' || me?.role === 'admin' || latestInviteCode) && (
                <button
                  type="button"
                  onClick={() => void handleCopyInviteLink()}
                  title={
                    latestInviteCode
                      ? 'Copy room invite link'
                      : 'Generate and copy a fresh room code & link'
                  }
                  className="sf-focus inline-flex cursor-pointer items-center gap-2 rounded-[12px] bg-[#38BDF8] px-4 py-2.5 text-xs font-bold text-[#08121F] hover:bg-[#0EA5E9]"
                >
                  {copiedKind === 'link' ? <Check className="size-3.5" /> : <Link2 className="size-3.5" />}
                  {copiedKind === 'link'
                    ? 'Invite link copied!'
                    : latestInviteCode
                      ? 'Copy invite link'
                      : 'New invite code'}
                </button>
              )}

              {(me?.role === 'owner' || me?.role === 'admin') && (
                <button
                  type="button"
                  onClick={() => void handleRotateInvite()}
                  title="Generate a fresh room code & invite link"
                  className="sf-focus grid size-9 cursor-pointer place-items-center rounded-[10px] border border-white/15 text-[#9AA4B2] hover:text-white"
                >
                  <RefreshCw className="size-3.5" />
                </button>
              )}
            </div>
          </div>

          {latestInviteCode && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-4 py-2.5 text-xs text-[#BAE6FD]">
              <div className="flex min-w-0 flex-wrap items-center gap-3">
                <span className="font-mono">
                  Code: <strong className="tracking-widest text-[#38BDF8]">{latestInviteCode}</strong>
                </span>
                <span className="truncate font-mono text-[#BAE6FD]/85">
                  {typeof window !== 'undefined' ? window.location.origin : ''}/?invite={latestInviteCode}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => void copyShare(latestInviteCode, 'code')}
                  className="inline-flex cursor-pointer items-center gap-1 font-bold text-[#38BDF8]"
                >
                  {copiedKind === 'code' ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                  {copiedKind === 'code' ? 'Copied' : 'Copy code'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyInviteLink()}
                  className="inline-flex cursor-pointer items-center gap-1 font-bold text-[#38BDF8]"
                >
                  {copiedKind === 'link' ? <Check className="size-3.5" /> : <Link2 className="size-3.5" />}
                  {copiedKind === 'link' ? 'Copied' : 'Copy link'}
                </button>
              </div>
            </div>
          )}

          {me && me.badges.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] tracking-wider text-[#9AA4B2] uppercase">
                <Award className="size-3.5 text-[#38BDF8]" />
                Badges:
              </span>
              {me.badges.map((b) => (
                <span
                  key={b}
                  className="rounded-full border border-white/10 bg-[#0A0A0D] px-3 py-1 text-xs font-medium text-[#F4F6FB]"
                >
                  {b}
                </span>
              ))}
            </div>
          )}

          <div className="flex items-center gap-1.5 overflow-x-auto rounded-[16px] border border-white/10 bg-[#0A0A0D] p-1.5 [scrollbar-width:none]">
            {TABS.map(({ id, label, icon: Icon }) => {
              const isActive = tab === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={cn(
                    'sf-focus flex shrink-0 cursor-pointer items-center gap-2 rounded-[12px] px-4 py-2.5 text-xs font-bold whitespace-nowrap transition-colors',
                    isActive
                      ? 'bg-[#38BDF8] text-[#08121F]'
                      : 'text-[#9AA4B2] hover:bg-white/[0.06] hover:text-[#F4F6FB]'
                  )}
                >
                  <Icon className="size-4" />
                  {label}
                </button>
              )
            })}
          </div>

          {tab === 'checklist' && (
            <YouTubeChecklistPanel
              roomId={room.id}
              isHost={me?.role === 'owner' || me?.role === 'admin'}
              playlists={room.playlists}
              members={room.members}
              currentUserId={room.currentUserId}
              searchFilter={searchFilter}
              onToggleVideo={handleToggleVideo}
              onPlaylistImported={() => void loadRoomSnapshot(room.id)}
              onRemovePlaylist={(pid) => void handleRemovePlaylist(pid)}
            />
          )}
          {tab === 'compare' && (
            <ComparisonPanel
              members={room.members}
              playlists={room.playlists}
              currentUserId={room.currentUserId}
              onUpdateCodingStats={handleUpdateCodingStats}
            />
          )}
          {tab === 'chat' && (
            <ChatAndGoalsPanel
              messages={room.messages}
              goals={room.goals}
              members={room.members}
              currentUserId={room.currentUserId}
              onSendMessage={handleSendMessage}
              onUpdateGoalProgress={handleUpdateGoal}
              onCreateGoal={handleCreateGoal}
            />
          )}
          {tab === 'focus' && (
            <PomodoroAndBuddyPanel
              members={room.members}
              onlineFocusingIds={onlineFocusingIds}
              session={focusSession}
              onSessionUpdate={handleFocusUpdate}
              onFocusStateChange={handleFocusState}
              onFocusComplete={handleFocusComplete}
            />
          )}
          {tab === 'whiteboard' && (
            <WhiteboardPanel strokes={strokes} onStrokesChange={handleStrokesChange} />
          )}
        </>
      )}
      </ScrollReveal>

      <CreateRoomModal
        key={showCreateModal ? initialModules.join(',') : 'closed'}
        open={showCreateModal}
        initialModules={initialModules}
        defaultDisplayName={guest?.displayName ?? ''}
        onClose={onCloseCreateModal}
        onRoomCreated={(roomId, code, createdGuest) => {
          setGuest(createdGuest)
          setJoinName(createdGuest.displayName)
          onAccountChange(createdGuest.displayName, Boolean(guest?.isSignedIn))
          setLatestInviteCode(code)
          void loadMyRooms(roomId)
        }}
      />

      <OptionalAuthModal
        key={showAuthModal ? `${guest?.id ?? 'anon'}-${guest?.isSignedIn ? 'in' : 'out'}` : 'closed'}
        open={showAuthModal}
        guest={guest}
        onClose={onCloseAuthModal}
        onAuthenticated={(authed) => {
          setGuest(authed)
          setJoinName(authed.displayName)
          onAccountChange(authed.displayName, true)
          void loadMyRooms()
        }}
        onSignedOut={() => {
          setGuest(null)
          setRoom(null)
          setRoomList([])
          setStrokes([])
          setFocusSession(DEFAULT_FOCUS)
          setLatestInviteCode(null)
          onAccountChange(null, false)
        }}
      />

      {showJoinModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="sf-card w-full max-w-md space-y-4 p-6">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-lg font-bold text-[#F4F6FB]">
                <Link2 className="size-5 text-[#38BDF8]" />
                Join a Study Room
              </h3>
              <button
                type="button"
                onClick={onCloseJoinModal}
                aria-label="Close"
                className="sf-focus grid size-8 cursor-pointer place-items-center rounded-lg text-[#9AA4B2] hover:bg-white/10 hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>
            <p className="text-xs text-[#9AA4B2]">
              Enter your name and the room code (or paste the invite link) shared by the host. No account needed.
            </p>
            <form onSubmit={handleJoinSubmit} className="space-y-3">
              <div>
                <label className="mb-1.5 block font-mono text-[10.5px] tracking-wider text-[#9AA4B2] uppercase">
                  Your Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={50}
                  value={joinName}
                  onChange={(e) => setJoinName(e.target.value)}
                  placeholder="e.g. Rohan"
                  className="sf-focus w-full rounded-[10px] border border-white/15 bg-[#000000] px-3.5 py-2.5 text-sm text-[#F4F6FB]"
                />
              </div>
              <div>
                <label className="mb-1.5 block font-mono text-[10.5px] tracking-wider text-[#9AA4B2] uppercase">
                  Room Code or Invite Link
                </label>
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={joinInput}
                  onChange={(e) => setJoinInput(e.target.value)}
                  placeholder="Paste invite link or 8-letter code"
                  className="sf-focus w-full rounded-[10px] border border-white/15 bg-[#000000] px-3.5 py-2.5 font-mono text-sm text-[#F4F6FB]"
                />
              </div>
              <button
                type="submit"
                disabled={joinLoading || joinName.trim().length < 2 || !joinInput.trim()}
                className="sf-focus inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[#38BDF8] py-2.5 text-sm font-bold text-[#08121F] hover:bg-[#0EA5E9] disabled:opacity-45"
              >
                {joinLoading && <Loader2 className="size-4 animate-spin" />}
                Join room
              </button>
              {joinMsg && (
                <p
                  className={`rounded-lg border px-3 py-2 text-xs ${
                    joinMsg.kind === 'ok'
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                      : 'border-red-500/30 bg-red-500/10 text-red-300'
                  }`}
                >
                  {joinMsg.text}
                </p>
              )}
            </form>
          </div>
        </div>
      )}
    </section>
  )
}
