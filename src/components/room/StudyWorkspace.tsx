'use client'

import { useCallback, useEffect, useState } from 'react'
import confetti from 'canvas-confetti'
import {
  Award,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Flame,
  KeyRound,
  ListChecks,
  Lock,
  MessageSquare,
  PenTool,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Timer,
  User,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { INITIAL_DEMO_ROOM } from '@/lib/demo-data'
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client'
import type {
  CodingStats,
  ModuleId,
  SharedGoal,
  StudyPlaylist,
  StudyRoomData,
} from '@/lib/types'
import { AuthModal } from './AuthModal'
import { YouTubeChecklistPanel } from './YouTubeChecklistPanel'
import { ComparisonPanel } from './ComparisonPanel'
import { ChatAndGoalsPanel } from './ChatAndGoalsPanel'
import { PomodoroAndBuddyPanel } from './PomodoroAndBuddyPanel'
import { WhiteboardPanel } from './WhiteboardPanel'

export type WorkspaceTab = 'checklist' | 'compare' | 'chat' | 'focus' | 'whiteboard'

interface SupabaseHealth {
  mode: 'demo' | 'live'
  configured: boolean
  envReady: { hasUrl: boolean; hasAnonKey: boolean; hasServiceKey: boolean }
  connected: boolean
  schemaReady: boolean
  message: string
}

interface RoomListItem {
  id: string
  name: string
  description: string
  enabledModules: ModuleId[]
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

interface Props {
  enabledModules: ModuleId[]
  searchFilter: string
  showJoinModal: boolean
  showSecurityModal: boolean
  onCloseJoinModal: () => void
  onCloseSecurityModal: () => void
  onFocusStateChange: (running: boolean) => void
}

export function StudyWorkspace({
  enabledModules,
  searchFilter,
  showJoinModal,
  showSecurityModal,
  onCloseJoinModal,
  onCloseSecurityModal,
  onFocusStateChange,
}: Props) {
  const [room, setRoom] = useState<StudyRoomData>(INITIAL_DEMO_ROOM)
  const [roomList, setRoomList] = useState<RoomListItem[]>([])
  const [tab, setTab] = useState<WorkspaceTab>('checklist')
  const [copiedCode, setCopiedCode] = useState(false)
  const [joinInput, setJoinInput] = useState('')
  const [joinMsg, setJoinMsg] = useState<string | null>(null)
  const [newRoomName, setNewRoomName] = useState('')
  const [createStatus, setCreateStatus] = useState<string | null>(null)
  const [showAuthModal, setShowAuthModal] = useState(false)
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [health, setHealth] = useState<SupabaseHealth | null>(null)
  const [checkingHealth, setCheckingHealth] = useState(false)

  const me = room.members.find((m) => m.id === room.currentUserId) ?? room.members[0]
  const isLiveRoom = Boolean(health?.mode === 'live' && UUID_RE.test(room.id) && userEmail)

  const checkHealth = useCallback(async () => {
    setCheckingHealth(true)
    try {
      const res = await fetch('/api/health/supabase', { cache: 'no-store' })
      if (res.ok) {
        setHealth((await res.json()) as SupabaseHealth)
      }
    } catch {
      // Non-fatal diagnostic check
    } finally {
      setCheckingHealth(false)
    }
  }, [])

  const loadRoomSnapshot = useCallback(async (roomId: string) => {
    const res = await fetch(`/api/rooms/${roomId}`, { cache: 'no-store' })
    if (!res.ok) return
    const data = await res.json()
    if (data.room) setRoom(data.room)
  }, [])

  const loadMyRooms = useCallback(async () => {
    const res = await fetch('/api/rooms', { cache: 'no-store' })
    if (!res.ok) return
    const data = await res.json()
    if (Array.isArray(data.rooms) && data.rooms.length > 0) {
      setRoomList(data.rooms)
      await loadRoomSnapshot(data.rooms[0].id)
    }
  }, [loadRoomSnapshot])

  useEffect(() => {
    let active = true
    fetch('/api/health/supabase', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) setHealth(data as SupabaseHealth)
      })
      .catch(() => {
        // Non-fatal diagnostic check
      })
    return () => {
      active = false
    }
  }, [])

  // Subscribe to Supabase Auth session when configured
  useEffect(() => {
    if (!isSupabaseConfigured()) return
    const supabase = createClient()
    supabase.auth.getUser().then(({ data }) => {
      const email = data.user?.email ?? null
      setUserEmail(email)
      if (email) void loadMyRooms()
    })
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const email = session?.user?.email ?? null
      setUserEmail(email)
      if (email) void loadMyRooms()
      else setRoom(INITIAL_DEMO_ROOM)
    })
    return () => subscription.unsubscribe()
  }, [loadMyRooms])

  // Live Supabase Realtime sync for chat, checklist progress, and room state
  useEffect(() => {
    if (!isLiveRoom || !isSupabaseConfigured()) return
    const supabase = createClient()
    const channel = supabase
      .channel(`study-room:${room.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `room_id=eq.${room.id}` },
        () => {
          void loadRoomSnapshot(room.id)
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'video_progress' },
        () => {
          void loadRoomSnapshot(room.id)
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'goal_progress' },
        () => {
          void loadRoomSnapshot(room.id)
        }
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [isLiveRoom, room.id, loadRoomSnapshot])

  const fireCelebrate = () => {
    try {
      confetti({
        particleCount: 55,
        spread: 65,
        origin: { y: 0.7 },
        colors: ['#FF814D', '#F5F3EF', '#FBBF24', '#34D399'],
      })
    } catch {
      // Optional visual effect
    }
  }

  const handleToggleVideo = useCallback(
    (playlistId: string, itemId: string) => {
      let nextCompleted = false
      let milestoneText: string | null = null

      setRoom((prev) => {
        const playlists = prev.playlists.map((pl) => {
          if (pl.id !== playlistId) return pl
          return {
            ...pl,
            items: pl.items.map((item) => {
              if (item.id !== itemId) return item
              const has = item.completedBy.includes(prev.currentUserId)
              nextCompleted = !has
              const nextDone = has
                ? item.completedBy.filter((id) => id !== prev.currentUserId)
                : [...item.completedBy, prev.currentUserId]
              if (!has) milestoneText = `completed "${item.title}"!`
              return { ...item, completedBy: nextDone }
            }),
          }
        })

        if (milestoneText) fireCelebrate()
        const currentMem = prev.members.find((m) => m.id === prev.currentUserId)
        const messages =
          milestoneText && currentMem
            ? [
                ...prev.messages,
                {
                  id: `msg-${Date.now()}`,
                  userId: currentMem.id,
                  authorName: currentMem.displayName,
                  authorColor: currentMem.avatarColor,
                  kind: 'milestone' as const,
                  content: milestoneText,
                  createdAt: new Date().toISOString(),
                },
              ]
            : prev.messages
        return { ...prev, playlists, messages }
      })

      // Persist straight to Supabase under RLS when live
      if (isLiveRoom && isSupabaseConfigured() && UUID_RE.test(itemId)) {
        const supabase = createClient()
        void supabase.from('video_progress').upsert(
          {
            playlist_item_id: itemId,
            user_id: room.currentUserId,
            completed: nextCompleted,
            completed_at: nextCompleted ? new Date().toISOString() : null,
          },
          { onConflict: 'playlist_item_id,user_id' }
        )
        if (milestoneText) {
          void supabase.from('messages').insert({
            room_id: room.id,
            user_id: room.currentUserId,
            kind: 'milestone',
            content: milestoneText,
          })
        }
      }
    },
    [isLiveRoom, room.currentUserId, room.id]
  )

  const handleImportPlaylist = (pl: StudyPlaylist) => {
    setRoom((prev) => ({
      ...prev,
      playlists: [pl, ...prev.playlists],
      messages: [
        ...prev.messages,
        {
          id: `msg-${Date.now()}`,
          userId: prev.currentUserId,
          authorName: me?.displayName ?? 'You',
          authorColor: me?.avatarColor ?? '#FF814D',
          kind: 'milestone',
          content: `imported playlist "${pl.title}" (${pl.items.length} lectures).`,
          createdAt: new Date().toISOString(),
        },
      ],
    }))
    if (isLiveRoom) void loadRoomSnapshot(room.id)
  }

  const handleRemovePlaylist = (playlistId: string) => {
    setRoom((prev) => ({
      ...prev,
      playlists: prev.playlists.filter((p) => p.id !== playlistId),
    }))
  }

  const handleSendMessage = (content: string) => {
    const clean = content.trim().slice(0, 1000)
    if (!clean) return
    setRoom((prev) => ({
      ...prev,
      messages: [
        ...prev.messages,
        {
          id: `msg-${Date.now()}`,
          userId: me?.id ?? prev.currentUserId,
          authorName: me?.displayName ?? 'You',
          authorColor: me?.avatarColor ?? '#FF814D',
          kind: 'chat',
          content: clean,
          createdAt: new Date().toISOString(),
        },
      ],
    }))
    if (isLiveRoom && isSupabaseConfigured()) {
      const supabase = createClient()
      void supabase.from('messages').insert({
        room_id: room.id,
        user_id: room.currentUserId,
        kind: 'chat',
        content: clean,
      })
    }
  }

  const handleUpdateGoal = (goalId: string, delta: number) => {
    let nextVal = 0
    setRoom((prev) => {
      let hitGoal: string | null = null
      const goals = prev.goals.map((g) => {
        if (g.id !== goalId) return g
        const cur = g.progressByUser[prev.currentUserId] ?? 0
        nextVal = Math.max(0, Math.min(g.targetCount, cur + delta))
        if (cur < g.targetCount && nextVal === g.targetCount) hitGoal = g.title
        return {
          ...g,
          progressByUser: { ...g.progressByUser, [prev.currentUserId]: nextVal },
        }
      })
      if (hitGoal) fireCelebrate()
      return {
        ...prev,
        goals,
        messages: hitGoal
          ? [
              ...prev.messages,
              {
                id: `msg-${Date.now()}`,
                userId: me?.id ?? prev.currentUserId,
                authorName: me?.displayName ?? 'You',
                authorColor: me?.avatarColor ?? '#FF814D',
                kind: 'milestone',
                content: `crushed the shared goal: "${hitGoal}"!`,
                createdAt: new Date().toISOString(),
              },
            ]
          : prev.messages,
      }
    })
    if (isLiveRoom && isSupabaseConfigured() && UUID_RE.test(goalId)) {
      const supabase = createClient()
      void supabase.from('goal_progress').upsert(
        { goal_id: goalId, user_id: room.currentUserId, current_count: nextVal },
        { onConflict: 'goal_id,user_id' }
      )
    }
  }

  const handleCreateGoal = (g: Omit<SharedGoal, 'id' | 'progressByUser'>) => {
    const tempId = `goal-${Date.now()}`
    setRoom((prev) => ({
      ...prev,
      goals: [
        {
          ...g,
          id: tempId,
          progressByUser: Object.fromEntries(prev.members.map((m) => [m.id, 0])),
        },
        ...prev.goals,
      ],
    }))
    if (isLiveRoom && isSupabaseConfigured()) {
      const supabase = createClient()
      void supabase
        .from('goals')
        .insert({
          room_id: room.id,
          created_by: room.currentUserId,
          title: g.title,
          target_count: g.targetCount,
          unit: g.unit,
          due_date: g.dueDate,
        })
        .then(() => void loadRoomSnapshot(room.id))
    }
  }

  const handleUpdateCodingStats = (memberId: string, stats: CodingStats) => {
    setRoom((prev) => ({
      ...prev,
      members: prev.members.map((m) =>
        m.id === memberId
          ? { ...m, coding: { ...m.coding, [stats.platform]: stats } }
          : m
      ),
    }))
  }

  const handleFocusComplete = useCallback((minutes: number) => {
    fireCelebrate()
    setRoom((prev) => {
      const currentMem = prev.members.find((m) => m.id === prev.currentUserId)
      return {
        ...prev,
        members: prev.members.map((m) =>
          m.id === prev.currentUserId
            ? { ...m, focusMinutesWeek: m.focusMinutesWeek + minutes }
            : m
        ),
        messages: currentMem
          ? [
              ...prev.messages,
              {
                id: `msg-${Date.now()}`,
                userId: currentMem.id,
                authorName: currentMem.displayName,
                authorColor: currentMem.avatarColor,
                kind: 'milestone',
                content: `completed a ${minutes}-minute Pomodoro focus sprint!`,
                createdAt: new Date().toISOString(),
              },
            ]
          : prev.messages,
      }
    })
  }, [])

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(room.inviteCode)
      setCopiedCode(true)
      window.setTimeout(() => setCopiedCode(false), 1800)
    } catch {
      // Ignore clipboard failure
    }
  }

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = joinInput.trim().toUpperCase()
    if (!/^[A-Z2-9]{6,12}$/.test(clean)) {
      setJoinMsg('Invite codes are 6–12 characters (A–Z, 2–9).')
      return
    }
    if (health?.mode !== 'live') {
      setJoinMsg(
        clean === room.inviteCode
          ? 'You are already in this demo room!'
          : 'Connect Supabase (.env.local) to verify live invite hashes across rooms.'
      )
      return
    }
    try {
      const res = await fetch('/api/rooms/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inviteCode: clean }),
      })
      const data = await res.json()
      if (!res.ok) {
        setJoinMsg(data.error ?? 'Could not join room.')
        return
      }
      setJoinMsg(`Joined "${data.room.name}"!`)
      setJoinInput('')
      await loadMyRooms()
    } catch {
      setJoinMsg('Network error joining room.')
    }
  }

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault()
    setCreateStatus(null)
    if (newRoomName.trim().length < 2) return
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newRoomName.trim(),
          enabledModules,
          inviteExpiresHours: 168,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setCreateStatus(data.error ?? 'Could not create room.')
        return
      }
      setRoom((prev) => ({
        ...prev,
        id: data.room.id,
        name: data.room.name,
        inviteCode: data.room.inviteCode,
        inviteExpiresAt: data.room.inviteExpiresAt,
        enabledModules: data.room.enabledModules,
      }))
      setNewRoomName('')
      setCreateStatus(
        `Created (${data.mode})! Save this invite code once: ${data.room.inviteCode}`
      )
      if (data.mode === 'live') await loadMyRooms()
    } catch {
      setCreateStatus('Network error creating room.')
    }
  }

  const TABS: Array<{ id: WorkspaceTab; label: string; icon: typeof ListChecks }> = [
    { id: 'checklist', label: 'YouTube Checklists', icon: ListChecks },
    { id: 'compare', label: 'Compare & LeetCode', icon: BarChart3 },
    { id: 'chat', label: 'Chat & Goals', icon: MessageSquare },
    { id: 'focus', label: 'Pomodoro & AI Buddy', icon: Timer },
    { id: 'whiteboard', label: 'Whiteboard', icon: PenTool },
  ]

  return (
    <section
      id="workspace"
      className="mx-auto w-full max-w-[1600px] space-y-5 px-5 pt-6 pb-20 sm:px-8 lg:px-14"
    >
      {/* Room Header + Supabase Status + Streaks Ribbon */}
      <div className="sf-card flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                'rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider uppercase',
                isLiveRoom
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-[#FF814D]/40 bg-[#FF814D]/15 text-[#FF814D]'
              )}
            >
              {isLiveRoom ? 'Supabase Live · RLS Active' : 'Active Room · Demo Mode'}
            </span>
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
              {enabledModules.length} modules enabled
            </span>
          </div>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#F5F3EF]">
            {room.name}
          </h2>
          <p className="mt-1 text-xs text-[#AAA7A3]">{room.description}</p>
          {roomList.length > 1 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {roomList.map((rm) => (
                <button
                  key={rm.id}
                  type="button"
                  onClick={() => void loadRoomSnapshot(rm.id)}
                  className={cn(
                    'cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
                    rm.id === room.id
                      ? 'border-[#FF814D] bg-[#FF814D] text-[#141414]'
                      : 'border-white/15 text-[#AAA7A3] hover:text-white'
                  )}
                >
                  {rm.name}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Account / Sign In button */}
          <button
            type="button"
            onClick={() => setShowAuthModal(true)}
            className="sf-focus flex cursor-pointer items-center gap-2 rounded-[14px] border border-white/15 bg-[#141414] px-3.5 py-2 text-xs font-semibold text-[#F5F3EF] hover:border-[#FF814D]/60"
          >
            <User className="size-4 text-[#FF814D]" />
            <span className="max-w-[120px] truncate">
              {userEmail ? userEmail.split('@')[0] : 'Sign In'}
            </span>
          </button>

          {/* Personal Streak Pill */}
          <div className="flex items-center gap-2 rounded-[14px] border border-white/10 bg-[#141414] px-3.5 py-2">
            <Flame className="size-4 text-[#FF814D]" />
            <div>
              <span className="block font-mono text-xs font-bold text-[#F5F3EF]">
                {me?.streakDays ?? 0}-day streak
              </span>
              <span className="block text-[10px] text-[#AAA7A3]">
                Best: {me?.longestStreak ?? 0}d
              </span>
            </div>
          </div>

          {/* Invite Code */}
          <button
            type="button"
            onClick={handleCopyInvite}
            className="sf-focus flex cursor-pointer items-center gap-2 rounded-[14px] border border-white/15 bg-[#141414] px-3.5 py-2 text-left transition-colors hover:border-[#FF814D]/60"
            title="Click to copy expiring invite code"
          >
            <KeyRound className="size-4 text-[#FF814D]" />
            <div>
              <span className="block font-mono text-xs font-bold tracking-wider text-[#F5F3EF]">
                {room.inviteCode}
              </span>
              <span className="block text-[10px] text-[#AAA7A3]">
                {copiedCode ? 'Copied!' : 'Invite code'}
              </span>
            </div>
            {copiedCode ? (
              <Check className="size-3.5 text-emerald-400" />
            ) : (
              <Copy className="size-3.5 text-[#AAA7A3]" />
            )}
          </button>
        </div>
      </div>

      {/* Achievements / Streaks Badges Strip */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] tracking-wider text-[#AAA7A3] uppercase">
          <Award className="size-3.5 text-[#FF814D]" />
          Your badges:
        </span>
        {(me?.badges ?? ['New Member']).map((b) => (
          <span
            key={b}
            className="rounded-full border border-white/10 bg-[#1D1C1B] px-3 py-1 text-xs font-medium text-[#F5F3EF]"
          >
            {b}
          </span>
        ))}
      </div>

      {/* In-Page Workspace Taskbar */}
      <div className="flex items-center gap-1.5 overflow-x-auto rounded-[16px] border border-white/10 bg-[#1D1C1B] p-1.5 [scrollbar-width:none]">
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
                  ? 'bg-[#FF814D] text-[#141414]'
                  : 'text-[#AAA7A3] hover:bg-white/[0.06] hover:text-[#F5F3EF]'
              )}
            >
              <Icon className="size-4" />
              {label}
            </button>
          )
        })}
      </div>

      {/* Active Panel */}
      {tab === 'checklist' && (
        <YouTubeChecklistPanel
          roomId={room.id}
          playlists={room.playlists}
          members={room.members}
          currentUserId={room.currentUserId}
          searchFilter={searchFilter}
          onToggleVideo={handleToggleVideo}
          onImportPlaylist={handleImportPlaylist}
          onRemovePlaylist={handleRemovePlaylist}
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
          onFocusStateChange={onFocusStateChange}
          onFocusComplete={handleFocusComplete}
        />
      )}
      {tab === 'whiteboard' && <WhiteboardPanel />}

      {/* Auth Modal */}
      <AuthModal
        open={showAuthModal}
        userEmail={userEmail}
        supabaseMode={health?.mode ?? 'demo'}
        onClose={() => setShowAuthModal(false)}
        onAuthChange={(email) => setUserEmail(email)}
      />

      {/* Join / Create Room Modal */}
      {showJoinModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div className="sf-card w-full max-w-md space-y-5 p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#F5F3EF]">Join or Create Study Room</h3>
              <button
                type="button"
                onClick={onCloseJoinModal}
                aria-label="Close dialog"
                className="sf-focus grid size-8 cursor-pointer place-items-center rounded-lg text-[#AAA7A3] hover:bg-white/10 hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleJoinRoom} className="space-y-2.5">
              <label className="block font-mono text-[10.5px] tracking-wider text-[#AAA7A3] uppercase">
                Join with expiring invite code
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={12}
                  value={joinInput}
                  onChange={(e) => setJoinInput(e.target.value.toUpperCase())}
                  placeholder="SF7K4M9Q"
                  className="sf-focus flex-1 rounded-[10px] border border-white/15 bg-[#141414] px-3 py-2 font-mono text-sm tracking-widest text-[#F5F3EF]"
                />
                <button
                  type="submit"
                  className="sf-focus cursor-pointer rounded-[10px] bg-[#FF814D] px-4 text-xs font-bold text-[#141414]"
                >
                  Join
                </button>
              </div>
              {joinMsg && <p className="text-xs text-[#FFC29F]">{joinMsg}</p>}
            </form>

            <div className="border-t border-white/10 pt-4">
              <form onSubmit={handleCreateRoom} className="space-y-2.5">
                <label className="block font-mono text-[10.5px] tracking-wider text-[#AAA7A3] uppercase">
                  Create a new private room
                </label>
                <input
                  type="text"
                  maxLength={64}
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  placeholder="e.g. Finals OS & DBMS Group"
                  className="sf-focus w-full rounded-[10px] border border-white/15 bg-[#141414] px-3 py-2 text-sm text-[#F5F3EF]"
                />
                <button
                  type="submit"
                  className="sf-focus inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-white/20 py-2 text-xs font-bold text-[#F5F3EF] hover:bg-white/10"
                >
                  <Sparkles className="size-3.5 text-[#FF814D]" />
                  Generate secure room &amp; invite hash
                </button>
                {createStatus && (
                  <p className="font-mono text-[11px] text-emerald-300">{createStatus}</p>
                )}
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Zero-Trust Security & Supabase Live Connection Modal */}
      {showSecurityModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div className="sf-card max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto p-6">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-lg font-bold text-[#F5F3EF]">
                <ShieldCheck className="size-5 text-emerald-400" />
                Supabase Status &amp; Security
              </h3>
              <button
                type="button"
                onClick={onCloseSecurityModal}
                aria-label="Close security modal"
                className="sf-focus grid size-8 cursor-pointer place-items-center rounded-lg text-[#AAA7A3] hover:bg-white/10 hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Live Supabase Connection Card */}
            <div className="space-y-2.5 rounded-[14px] border border-white/10 bg-[#141414] p-4">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-xs font-bold text-[#F5F3EF]">
                  <Database className="size-4 text-[#FF814D]" />
                  Supabase Backend
                </span>
                <button
                  type="button"
                  onClick={() => void checkHealth()}
                  disabled={checkingHealth}
                  className="sf-focus inline-flex cursor-pointer items-center gap-1 rounded-md border border-white/15 px-2.5 py-1 font-mono text-[10px] text-[#AAA7A3] hover:text-white"
                >
                  <RefreshCw className={cn('size-3', checkingHealth && 'animate-spin')} />
                  Check
                </button>
              </div>
              <p className="text-xs text-[#AAA7A3]">
                {health?.message ?? 'Checking Supabase configuration...'}
              </p>
              {health && (
                <div className="grid grid-cols-2 gap-1.5 font-mono text-[10.5px]">
                  {[
                    ['URL set', health.envReady.hasUrl],
                    ['Anon key set', health.envReady.hasAnonKey],
                    ['Service key set', health.envReady.hasServiceKey],
                    ['Schema ready', health.schemaReady],
                  ].map(([lbl, ok]) => (
                    <div
                      key={lbl as string}
                      className={cn(
                        'flex items-center gap-1.5 rounded-md border px-2 py-1',
                        ok
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                          : 'border-white/10 bg-white/[0.03] text-[#AAA7A3]'
                      )}
                    >
                      <CheckCircle2 className="size-3 shrink-0" />
                      {lbl}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <ul className="space-y-2 text-xs text-[#F5F3EF]">
              {[
                'Per-request CSP nonce via src/proxy.ts + SSR auth cookie refresh',
                'Strict headers: HSTS, X-Frame-Options: DENY, nosniff, Referrer-Policy, COOP',
                'Deny-by-default RLS on all 17 tables + anon revoked (supabase/schema.sql)',
                'CSRF same-origin validation + Upstash Redis rate limiting (with memory fallback)',
                'SSRF-safe YouTube playlist parser & fixed-host LeetCode / Codeforces adapters',
                'Zod validation on every API route & whiteboard JSON payload cap',
                'Cryptographic invite codes (SHA-256 hashed at rest, expiring)',
                'AI Study Buddy server-only key, hourly + daily account quota',
              ].map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2 rounded-lg border border-white/8 bg-[#141414] px-3 py-2"
                >
                  <Lock className="mt-0.5 size-3.5 shrink-0 text-emerald-400" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  )
}
