'use client'

import { useCallback, useEffect, useState } from 'react'
import confetti from 'canvas-confetti'
import {
  Award,
  BarChart3,
  Check,
  Copy,
  Flame,
  Link2,
  ListChecks,
  MessageSquare,
  PenTool,
  Plus,
  RefreshCw,
  Timer,
  Users,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client'
import { whiteboardSceneSchema } from '@/lib/security/validation'
import type {
  CodingStats,
  ModuleId,
  SharedGoal,
  StudyRoomData,
  WhiteboardStroke,
} from '@/lib/types'
import { AuthModal } from './AuthModal'
import { CreateRoomModal } from './CreateRoomModal'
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
  onSetPendingInvite: (code: string) => void
  onClearPendingInvite: () => void
  onUserLabelChange: (label: string | null) => void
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
  onSetPendingInvite,
  onClearPendingInvite,
  onUserLabelChange,
  onFocusStateChange,
}: Props) {
  const [room, setRoom] = useState<StudyRoomData | null>(null)
  const [roomList, setRoomList] = useState<RoomListItem[]>([])
  const [tab, setTab] = useState<WorkspaceTab>('checklist')
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [latestInviteCode, setLatestInviteCode] = useState<string | null>(null)
  const [copiedLink, setCopiedLink] = useState(false)
  const [joinInput, setJoinInput] = useState('')
  const [joinMsg, setJoinMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const [focusSession, setFocusSession] = useState<FocusSessionState>(DEFAULT_FOCUS)
  const [strokes, setStrokes] = useState<WhiteboardStroke[]>([])
  const [onlineFocusingIds, setOnlineFocusingIds] = useState<string[]>([])
  const [isFocusingLocal, setIsFocusingLocal] = useState(false)

  const me = room?.members.find((m) => m.id === room.currentUserId)

  const loadRoomExtras = useCallback(async (roomId: string) => {
    if (!isSupabaseConfigured()) return
    const supabase = createClient()
    const [focusRes, wbRes] = await Promise.all([
      supabase
        .from('focus_sessions')
        .select('mode, duration_sec, remaining_sec, status, started_at')
        .eq('room_id', roomId)
        .maybeSingle(),
      supabase
        .from('whiteboards')
        .select('scene_json')
        .eq('room_id', roomId)
        .maybeSingle(),
    ])
    if (focusRes.data) {
      setFocusSession({
        mode: focusRes.data.mode as FocusSessionState['mode'],
        durationSec: focusRes.data.duration_sec,
        remainingSec: focusRes.data.remaining_sec,
        status: focusRes.data.status as FocusSessionState['status'],
        startedAt: focusRes.data.started_at,
      })
    }
    if (wbRes.data?.scene_json) {
      const parsed = whiteboardSceneSchema.safeParse(wbRes.data.scene_json)
      if (parsed.success) setStrokes(parsed.data.strokes)
    }
  }, [])

  const loadRoomSnapshot = useCallback(
    async (roomId: string) => {
      const res = await fetch(`/api/rooms/${roomId}`, { cache: 'no-store' })
      if (!res.ok) return
      const data = await res.json()
      if (data.room) {
        setRoom(data.room)
        await loadRoomExtras(roomId)
      }
    },
    [loadRoomExtras]
  )

  const loadMyRooms = useCallback(
    async (preferRoomId?: string) => {
      const res = await fetch('/api/rooms', { cache: 'no-store' })
      if (!res.ok) return
      const data = await res.json()
      const list = (data.rooms ?? []) as RoomListItem[]
      setRoomList(list)
      if (list.length > 0) {
        const targetId =
          (preferRoomId && list.some((r) => r.id === preferRoomId) ? preferRoomId : list[0].id)
        await loadRoomSnapshot(targetId)
      } else {
        setRoom(null)
      }
    },
    [loadRoomSnapshot]
  )

  const joinByCode = useCallback(
    async (rawCode: string) => {
      const clean = rawCode.trim().toUpperCase()
      if (!/^[A-Z2-9]{6,12}$/.test(clean)) {
        setJoinMsg({ kind: 'err', text: 'Enter a valid invite code or link.' })
        return false
      }
      const res = await fetch('/api/rooms/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inviteCode: clean }),
      })
      const data = await res.json()
      if (!res.ok) {
        setJoinMsg({ kind: 'err', text: data.error ?? 'Could not join room.' })
        return false
      }
      setJoinMsg({ kind: 'ok', text: `Joined "${data.room.name}"!` })
      setJoinInput('')
      await loadMyRooms(data.room.id)
      document.getElementById('workspace')?.scrollIntoView({ behavior: 'smooth' })
      return true
    },
    [loadMyRooms]
  )

  // Auth listener
  useEffect(() => {
    if (!isSupabaseConfigured()) return
    const supabase = createClient()
    supabase.auth.getUser().then(({ data }) => {
      const email = data.user?.email ?? null
      setUserEmail(email)
      onUserLabelChange(email ? email.split('@')[0] : null)
      if (email) void loadMyRooms()
    })
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const email = session?.user?.email ?? null
      setUserEmail(email)
      onUserLabelChange(email ? email.split('@')[0] : null)
      if (email) {
        void loadMyRooms()
      } else {
        setRoom(null)
        setRoomList([])
        setStrokes([])
        setFocusSession(DEFAULT_FOCUS)
      }
    })
    return () => subscription.unsubscribe()
  }, [loadMyRooms, onUserLabelChange])

  // Auto-join when friend clicked host's invite link and is signed in
  useEffect(() => {
    if (!pendingInviteCode || !userEmail) return
    let active = true
    const raf = requestAnimationFrame(() => {
      onCloseAuthModal()
      void joinByCode(pendingInviteCode).then((ok) => {
        if (!active) return
        onClearPendingInvite()
        if (!ok) onOpenJoinModal()
      })
    })
    return () => {
      active = false
      cancelAnimationFrame(raf)
    }
  }, [pendingInviteCode, userEmail, joinByCode, onClearPendingInvite, onCloseAuthModal, onOpenJoinModal])

  // Live Realtime updates + Presence for focusing status
  useEffect(() => {
    if (!room?.id || !userEmail || !isSupabaseConfigured()) return
    const supabase = createClient()
    const channel = supabase
      .channel(`room:${room.id}`, {
        config: { presence: { key: room.currentUserId } },
      })
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `room_id=eq.${room.id}` },
        () => void loadRoomSnapshot(room.id)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'video_progress' },
        () => void loadRoomSnapshot(room.id)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'goal_progress' },
        () => void loadRoomSnapshot(room.id)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'focus_sessions', filter: `room_id=eq.${room.id}` },
        () => void loadRoomExtras(room.id)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'whiteboards', filter: `room_id=eq.${room.id}` },
        () => void loadRoomExtras(room.id)
      )
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState<{ focusing?: boolean }>()
        const ids = Object.entries(state)
          .filter(([, metas]) => metas.some((meta) => meta.focusing))
          .map(([key]) => key)
        setOnlineFocusingIds(ids)
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({ focusing: isFocusingLocal })
        }
      })

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [room?.id, room?.currentUserId, userEmail, isFocusingLocal, loadRoomSnapshot, loadRoomExtras])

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
      if (!room || !isSupabaseConfigured()) return
      let nextCompleted = false
      let milestoneText: string | null = null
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
              if (!has) milestoneText = `completed "${item.title}"!`
              return {
                ...item,
                completedBy: has
                  ? item.completedBy.filter((id) => id !== prev.currentUserId)
                  : [...item.completedBy, prev.currentUserId],
              }
            }),
          }
        })
        if (milestoneText) fireCelebrate()
        return { ...prev, playlists }
      })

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
    },
    [room]
  )

  const handleRemovePlaylist = async (playlistId: string) => {
    const res = await fetch(`/api/playlists/${playlistId}`, { method: 'DELETE' })
    if (res.ok && room) void loadRoomSnapshot(room.id)
  }

  const handleSendMessage = (content: string) => {
    if (!room || !isSupabaseConfigured()) return
    const clean = content.trim().slice(0, 1000)
    if (!clean) return
    const supabase = createClient()
    void supabase.from('messages').insert({
      room_id: room.id,
      user_id: room.currentUserId,
      kind: 'chat',
      content: clean,
    })
  }

  const handleUpdateGoal = (goalId: string, delta: number) => {
    if (!room || !isSupabaseConfigured()) return
    let nextVal = 0
    let hitTitle: string | null = null
    setRoom((prev) => {
      if (!prev) return prev
      const goals = prev.goals.map((g) => {
        if (g.id !== goalId) return g
        const cur = g.progressByUser[prev.currentUserId] ?? 0
        nextVal = Math.max(0, Math.min(g.targetCount, cur + delta))
        if (cur < g.targetCount && nextVal === g.targetCount) hitTitle = g.title
        return {
          ...g,
          progressByUser: { ...g.progressByUser, [prev.currentUserId]: nextVal },
        }
      })
      return { ...prev, goals }
    })
    if (hitTitle) fireCelebrate()
    const supabase = createClient()
    void supabase.from('goal_progress').upsert(
      { goal_id: goalId, user_id: room.currentUserId, current_count: nextVal },
      { onConflict: 'goal_id,user_id' }
    )
    if (hitTitle) {
      void supabase.from('messages').insert({
        room_id: room.id,
        user_id: room.currentUserId,
        kind: 'milestone',
        content: `completed the goal "${hitTitle}"!`,
      })
    }
  }

  const handleCreateGoal = (g: Omit<SharedGoal, 'id' | 'progressByUser'>) => {
    if (!room || !isSupabaseConfigured()) return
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
      if (!room || !isSupabaseConfigured()) return
      const supabase = createClient()
      void supabase.from('focus_sessions').upsert(
        {
          room_id: room.id,
          host_id: room.currentUserId,
          mode: next.mode,
          duration_sec: next.durationSec,
          remaining_sec: next.remainingSec,
          status: next.status,
          started_at: next.startedAt,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'room_id' }
      )
    },
    [room]
  )

  const handleFocusState = useCallback(
    (running: boolean) => {
      setIsFocusingLocal(running)
      onFocusStateChange(running)
    },
    [onFocusStateChange]
  )

  const handleFocusComplete = useCallback(
    (minutes: number) => {
      fireCelebrate()
      if (!room || !isSupabaseConfigured()) return
      const supabase = createClient()
      void supabase.from('messages').insert({
        room_id: room.id,
        user_id: room.currentUserId,
        kind: 'milestone',
        content: `finished a ${minutes}-minute focus sprint!`,
      })
    },
    [room]
  )

  const handleStrokesChange = useCallback(
    (next: WhiteboardStroke[]) => {
      setStrokes(next)
      if (!room || !isSupabaseConfigured()) return
      const supabase = createClient()
      void supabase.from('whiteboards').upsert(
        {
          room_id: room.id,
          scene_json: { strokes: next },
          updated_by: room.currentUserId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'room_id' }
      )
    },
    [room]
  )

  const handleRotateInvite = async () => {
    if (!room) return
    const res = await fetch(`/api/rooms/${room.id}/invite`, { method: 'POST' })
    if (!res.ok) return
    const data = await res.json()
    setLatestInviteCode(data.inviteCode)
    const link = `${window.location.origin}/?invite=${data.inviteCode}`
    try {
      await navigator.clipboard.writeText(link)
      setCopiedLink(true)
      window.setTimeout(() => setCopiedLink(false), 1800)
    } catch {
      // Ignore clipboard failure
    }
  }

  const handleCopyInviteLink = async () => {
    if (!latestInviteCode) {
      await handleRotateInvite()
      return
    }
    const link = `${window.location.origin}/?invite=${latestInviteCode}`
    try {
      await navigator.clipboard.writeText(link)
      setCopiedLink(true)
      window.setTimeout(() => setCopiedLink(false), 1800)
    } catch {
      // Ignore clipboard failure
    }
  }

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const m = joinInput.match(/invite=([A-Z2-9]{6,12})/i)
    const code = (m ? m[1] : joinInput).trim().toUpperCase()
    if (!userEmail) {
      if (!/^[A-Z2-9]{6,12}$/.test(code)) {
        setJoinMsg({ kind: 'err', text: 'Enter a valid invite code or link.' })
        return
      }
      onSetPendingInvite(code)
      setJoinMsg(null)
      onCloseJoinModal()
      onOpenAuthModal()
      return
    }
    const ok = await joinByCode(code)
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
      {!room ? (
        <div className="sf-card flex flex-col items-center justify-center px-6 py-16 text-center">
          <div className="grid size-14 place-items-center rounded-2xl bg-[#38BDF8]/15 text-[#38BDF8]">
            <Users className="size-7" />
          </div>
          <h2 className="mt-5 text-2xl font-bold tracking-tight text-[#F4F6FB]">
            {userEmail ? 'Create or join your first study room' : 'Start studying with your friends'}
          </h2>
          <p className="mt-2 max-w-md text-sm text-[#9AA4B2]">
            {userEmail
              ? 'Everything stays blank until you and your friends join a room, add playlists, and update your progress.'
              : 'Sign in, create a private room, and share the invite link with your friends.'}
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
              Join with Invite Link
            </button>
            {!userEmail && (
              <button
                type="button"
                onClick={onOpenAuthModal}
                className="sf-focus inline-flex h-11 cursor-pointer items-center rounded-[12px] border border-[#38BDF8]/40 px-5 text-sm font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/10"
              >
                Sign In
              </button>
            )}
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
              <div className="flex items-center gap-2 rounded-[12px] border border-white/10 bg-[#0F1115] px-3.5 py-2">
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

              {(me?.role === 'owner' || me?.role === 'admin' || latestInviteCode) && (
                <button
                  type="button"
                  onClick={() => void handleCopyInviteLink()}
                  title={
                    latestInviteCode
                      ? 'Copy room invite link'
                      : 'Generate and copy a fresh invite link'
                  }
                  className="sf-focus inline-flex cursor-pointer items-center gap-2 rounded-[12px] bg-[#38BDF8] px-4 py-2.5 text-xs font-bold text-[#08121F] hover:bg-[#0EA5E9]"
                >
                  {copiedLink ? <Check className="size-3.5" /> : <Link2 className="size-3.5" />}
                  {copiedLink
                    ? 'Invite link copied!'
                    : latestInviteCode
                      ? 'Copy invite link'
                      : 'New invite link'}
                </button>
              )}

              {(me?.role === 'owner' || me?.role === 'admin') && (
                <button
                  type="button"
                  onClick={() => void handleRotateInvite()}
                  title="Generate a fresh invite link"
                  className="sf-focus grid size-9 cursor-pointer place-items-center rounded-[10px] border border-white/15 text-[#9AA4B2] hover:text-white"
                >
                  <RefreshCw className="size-3.5" />
                </button>
              )}
            </div>
          </div>

          {latestInviteCode && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-4 py-2.5 text-xs text-[#BAE6FD]">
              <span className="font-mono truncate">
                Share link: {typeof window !== 'undefined' ? window.location.origin : ''}/?invite={latestInviteCode}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyInviteLink()}
                className="inline-flex cursor-pointer items-center gap-1 font-bold text-[#38BDF8]"
              >
                <Copy className="size-3.5" />
                Copy
              </button>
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
                  className="rounded-full border border-white/10 bg-[#161A22] px-3 py-1 text-xs font-medium text-[#F4F6FB]"
                >
                  {b}
                </span>
              ))}
            </div>
          )}

          <div className="flex items-center gap-1.5 overflow-x-auto rounded-[16px] border border-white/10 bg-[#161A22] p-1.5 [scrollbar-width:none]">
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

      <AuthModal
        open={showAuthModal}
        userEmail={userEmail}
        pendingInviteCode={pendingInviteCode}
        onClose={onCloseAuthModal}
        onAuthChange={(email) => setUserEmail(email)}
      />

      <CreateRoomModal
        key={showCreateModal ? initialModules.join(',') : 'closed'}
        open={showCreateModal}
        initialModules={initialModules}
        userEmail={userEmail}
        onClose={onCloseCreateModal}
        onRequireAuth={onOpenAuthModal}
        onRoomCreated={(roomId, code) => {
          setLatestInviteCode(code)
          void loadMyRooms(roomId)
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
              Paste the invite link or code shared by your friend who created the room.
            </p>
            <form onSubmit={handleJoinSubmit} className="space-y-3">
              <input
                type="text"
                maxLength={200}
                value={joinInput}
                onChange={(e) => setJoinInput(e.target.value)}
                placeholder="Paste invite link or 8-letter code"
                className="sf-focus w-full rounded-[10px] border border-white/15 bg-[#0F1115] px-3.5 py-2.5 font-mono text-sm text-[#F4F6FB]"
              />
              <button
                type="submit"
                className="sf-focus w-full cursor-pointer rounded-[10px] bg-[#38BDF8] py-2.5 text-sm font-bold text-[#08121F] hover:bg-[#0EA5E9]"
              >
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
