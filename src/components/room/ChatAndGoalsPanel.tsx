'use client'

import { useState } from 'react'
import { Flame, MessageSquare, Minus, Plus, Send, Target } from 'lucide-react'
import type { ChatMessage, SharedGoal, StudyMember } from '@/lib/types'

interface Props {
  messages: ChatMessage[]
  goals: SharedGoal[]
  members: StudyMember[]
  currentUserId: string
  onSendMessage: (content: string) => void
  onUpdateGoalProgress: (goalId: string, delta: number) => void
  onCreateGoal: (goal: Omit<SharedGoal, 'id' | 'progressByUser'>) => void
}

export function ChatAndGoalsPanel({
  messages,
  goals,
  members,
  currentUserId,
  onSendMessage,
  onUpdateGoalProgress,
  onCreateGoal,
}: Props) {
  const [draft, setDraft] = useState('')
  const [showGoalForm, setShowGoalForm] = useState(false)
  const [goalTitle, setGoalTitle] = useState('')
  const [goalTarget, setGoalTarget] = useState(5)
  const [goalUnit, setGoalUnit] = useState<SharedGoal['unit']>('problems')
  const [goalDue, setGoalDue] = useState('2026-12-30')

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = draft.trim()
    if (!clean) return
    onSendMessage(clean.slice(0, 1000))
    setDraft('')
  }

  const handleGoalSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (goalTitle.trim().length < 2) return
    onCreateGoal({
      title: goalTitle.trim().slice(0, 120),
      targetCount: Math.max(1, Math.min(500, goalTarget)),
      unit: goalUnit,
      dueDate: goalDue,
    })
    setGoalTitle('')
    setGoalTarget(5)
    setShowGoalForm(false)
  }

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* Live Room Chat (React text rendering escapes all input -> XSS-safe) */}
      <div className="sf-card flex h-[540px] flex-col overflow-hidden lg:col-span-6">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#F5F3EF]">
            <MessageSquare className="size-4 text-[#FF814D]" />
            Group Chat &amp; Activity Feed
          </h3>
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-emerald-400">
            <span className="size-2 rounded-full bg-emerald-400 animate-pulse" />
            {members.length} in room
          </span>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {messages.map((msg) => {
            const isMine = msg.userId === currentUserId
            if (msg.kind === 'milestone') {
              return (
                <div
                  key={msg.id}
                  className="flex items-center gap-2.5 rounded-[12px] border border-[#FF814D]/25 bg-[#FF814D]/10 px-3 py-2 text-xs text-[#FFD4BA]"
                >
                  <Flame className="size-3.5 shrink-0 text-[#FF814D]" />
                  <span>
                    <strong className="text-[#F5F3EF]">{msg.authorName}</strong> {msg.content}
                  </span>
                </div>
              )
            }
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <span className="mb-1 font-mono text-[10px] text-[#AAA7A3]">
                  {msg.authorName}
                </span>
                <div
                  className={`max-w-[85%] rounded-[14px] px-3.5 py-2.5 text-sm leading-snug whitespace-pre-wrap break-words ${
                    isMine
                      ? 'bg-[#FF814D] font-medium text-[#141414]'
                      : 'border border-white/10 bg-[#141414] text-[#F5F3EF]'
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            )
          })}
        </div>

        <form
          onSubmit={handleChatSubmit}
          className="flex items-center gap-2 border-t border-white/10 bg-[#181716] p-3"
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={1000}
            placeholder="Message your study group (max 1,000 chars)..."
            className="sf-focus flex-1 rounded-[10px] border border-white/15 bg-[#141414] px-3 py-2 text-sm text-[#F5F3EF] placeholder:text-[#AAA7A3]/60"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            aria-label="Send message"
            className="sf-focus grid size-10 shrink-0 cursor-pointer place-items-center rounded-[10px] bg-[#FF814D] text-[#141414] transition-colors hover:bg-[#F26A33] disabled:opacity-40"
          >
            <Send className="size-4" />
          </button>
        </form>
      </div>

      {/* Shared Goals Board */}
      <div className="sf-card flex h-[540px] flex-col overflow-hidden lg:col-span-6">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#F5F3EF]">
            <Target className="size-4 text-[#FF814D]" />
            Shared Study Goals
          </h3>
          <button
            type="button"
            onClick={() => setShowGoalForm((v) => !v)}
            className="sf-focus inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#FF814D]/40 bg-[#FF814D]/15 px-2.5 py-1 text-xs font-semibold text-[#FF814D] hover:bg-[#FF814D]/25"
          >
            <Plus className="size-3.5" />
            New goal
          </button>
        </div>

        <div className="flex-1 space-y-3.5 overflow-y-auto p-4">
          {showGoalForm && (
            <form
              onSubmit={handleGoalSubmit}
              className="space-y-2.5 rounded-[14px] border border-[#FF814D]/40 bg-[#141414] p-3.5"
            >
              <input
                type="text"
                required
                maxLength={120}
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                placeholder="Goal title (e.g. Solve 10 DP problems)"
                className="sf-focus w-full rounded-lg border border-white/15 bg-[#1D1C1B] px-3 py-2 text-xs text-[#F5F3EF]"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(Number(e.target.value))}
                  className="sf-focus rounded-lg border border-white/15 bg-[#1D1C1B] px-2.5 py-1.5 text-xs text-[#F5F3EF]"
                />
                <select
                  value={goalUnit}
                  onChange={(e) => setGoalUnit(e.target.value as SharedGoal['unit'])}
                  className="sf-focus rounded-lg border border-white/15 bg-[#1D1C1B] px-2 py-1.5 text-xs text-[#F5F3EF]"
                >
                  <option value="problems">problems</option>
                  <option value="videos">videos</option>
                  <option value="hours">hours</option>
                  <option value="chapters">chapters</option>
                </select>
                <input
                  type="date"
                  value={goalDue}
                  onChange={(e) => setGoalDue(e.target.value)}
                  className="sf-focus rounded-lg border border-white/15 bg-[#1D1C1B] px-2 py-1.5 text-xs text-[#F5F3EF]"
                />
              </div>
              <button
                type="submit"
                className="sf-focus w-full cursor-pointer rounded-lg bg-[#FF814D] py-1.5 text-xs font-bold text-[#141414]"
              >
                Add shared goal
              </button>
            </form>
          )}

          {goals.map((goal) => {
            const mine = goal.progressByUser[currentUserId] ?? 0
            return (
              <div
                key={goal.id}
                className="rounded-[14px] border border-white/10 bg-[#141414] p-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-[#F5F3EF]">{goal.title}</h4>
                    <p className="mt-0.5 font-mono text-[10.5px] text-[#AAA7A3]">
                      Target: {goal.targetCount} {goal.unit} · Due {goal.dueDate}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onUpdateGoalProgress(goal.id, -1)}
                      aria-label="Decrease progress"
                      className="sf-focus grid size-7 cursor-pointer place-items-center rounded-md border border-white/15 text-[#AAA7A3] hover:text-white"
                    >
                      <Minus className="size-3.5" />
                    </button>
                    <span className="min-w-[44px] text-center font-mono text-xs font-bold text-[#FF814D]">
                      {mine}/{goal.targetCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateGoalProgress(goal.id, 1)}
                      aria-label="Increase progress"
                      className="sf-focus grid size-7 cursor-pointer place-items-center rounded-md border border-[#FF814D]/50 bg-[#FF814D]/15 text-[#FF814D] hover:bg-[#FF814D]/25"
                    >
                      <Plus className="size-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  {members.map((mem) => {
                    const val = goal.progressByUser[mem.id] ?? 0
                    const pct = Math.min(100, Math.round((val / goal.targetCount) * 100))
                    return (
                      <div key={mem.id} className="text-[11px]">
                        <div className="flex justify-between">
                          <span className="truncate text-[#AAA7A3]">
                            {mem.displayName.split(' ')[0]}
                          </span>
                          <span className="font-mono text-[#F5F3EF]">{pct}%</span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{ width: `${pct}%`, backgroundColor: mem.avatarColor }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
