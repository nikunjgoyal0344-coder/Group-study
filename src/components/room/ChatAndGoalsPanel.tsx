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
  const [goalDue, setGoalDue] = useState(() =>
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  )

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
      <div className="sf-card flex h-[540px] flex-col overflow-hidden lg:col-span-6">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#F4F6FB]">
            <MessageSquare className="size-4 text-[#38BDF8]" />
            Group Chat
          </h3>
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-emerald-400">
            <span className="size-2 rounded-full bg-emerald-400 animate-pulse" />
            {members.length} {members.length === 1 ? 'member' : 'members'}
          </span>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <MessageSquare className="size-7 text-[#38BDF8]/50" />
              <p className="mt-2 text-sm font-semibold text-[#F4F6FB]">No messages yet</p>
              <p className="mt-0.5 text-xs text-[#9AA4B2]">Say hi to kick off the conversation.</p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMine = msg.userId === currentUserId
              if (msg.kind === 'milestone') {
                return (
                  <div
                    key={msg.id}
                    className="flex items-center gap-2.5 rounded-[12px] border border-[#38BDF8]/25 bg-[#38BDF8]/10 px-3 py-2 text-xs text-[#BAE6FD]"
                  >
                    <Flame className="size-3.5 shrink-0 text-[#38BDF8]" />
                    <span>
                      <strong className="text-[#F4F6FB]">{msg.authorName}</strong> {msg.content}
                    </span>
                  </div>
                )
              }
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                >
                  <span className="mb-1 font-mono text-[10px] text-[#9AA4B2]">
                    {msg.authorName}
                  </span>
                  <div
                    className={`max-w-[85%] rounded-[14px] px-3.5 py-2.5 text-sm leading-snug whitespace-pre-wrap break-words ${
                      isMine
                        ? 'bg-[#38BDF8] font-medium text-[#08121F]'
                        : 'border border-white/10 bg-[#0F1115] text-[#F4F6FB]'
                    }`}
                  >
                    {msg.content}
                  </div>
                </div>
              )
            })
          )}
        </div>

        <form
          onSubmit={handleChatSubmit}
          className="flex items-center gap-2 border-t border-white/10 bg-[#12161E] p-3"
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={1000}
            placeholder="Write a message..."
            className="sf-focus flex-1 rounded-[10px] border border-white/15 bg-[#0F1115] px-3 py-2 text-sm text-[#F4F6FB] placeholder:text-[#9AA4B2]/60"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            aria-label="Send message"
            className="sf-focus grid size-10 shrink-0 cursor-pointer place-items-center rounded-[10px] bg-[#38BDF8] text-[#08121F] transition-colors hover:bg-[#0EA5E9] disabled:opacity-40"
          >
            <Send className="size-4" />
          </button>
        </form>
      </div>

      <div className="sf-card flex h-[540px] flex-col overflow-hidden lg:col-span-6">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#F4F6FB]">
            <Target className="size-4 text-[#38BDF8]" />
            Shared Goals
          </h3>
          <button
            type="button"
            onClick={() => setShowGoalForm((v) => !v)}
            className="sf-focus inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#38BDF8]/40 bg-[#38BDF8]/15 px-2.5 py-1 text-xs font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/25"
          >
            <Plus className="size-3.5" />
            New goal
          </button>
        </div>

        <div className="flex-1 space-y-3.5 overflow-y-auto p-4">
          {showGoalForm && (
            <form
              onSubmit={handleGoalSubmit}
              className="space-y-2.5 rounded-[14px] border border-[#38BDF8]/40 bg-[#0F1115] p-3.5"
            >
              <input
                type="text"
                required
                maxLength={120}
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                placeholder="Goal title (e.g. Finish 10 problems)"
                className="sf-focus w-full rounded-lg border border-white/15 bg-[#161A22] px-3 py-2 text-xs text-[#F4F6FB]"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(Number(e.target.value))}
                  className="sf-focus rounded-lg border border-white/15 bg-[#161A22] px-2.5 py-1.5 text-xs text-[#F4F6FB]"
                />
                <select
                  value={goalUnit}
                  onChange={(e) => setGoalUnit(e.target.value as SharedGoal['unit'])}
                  className="sf-focus rounded-lg border border-white/15 bg-[#161A22] px-2 py-1.5 text-xs text-[#F4F6FB]"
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
                  className="sf-focus rounded-lg border border-white/15 bg-[#161A22] px-2 py-1.5 text-xs text-[#F4F6FB]"
                />
              </div>
              <button
                type="submit"
                className="sf-focus w-full cursor-pointer rounded-lg bg-[#38BDF8] py-1.5 text-xs font-bold text-[#08121F]"
              >
                Add goal
              </button>
            </form>
          )}

          {goals.length === 0 && !showGoalForm ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <Target className="size-7 text-[#38BDF8]/50" />
              <p className="mt-2 text-sm font-semibold text-[#F4F6FB]">No goals set yet</p>
              <p className="mt-0.5 text-xs text-[#9AA4B2]">
                Click &ldquo;New goal&rdquo; to set a shared target with your friends.
              </p>
            </div>
          ) : (
            goals.map((goal) => {
              const mine = goal.progressByUser[currentUserId] ?? 0
              return (
                <div
                  key={goal.id}
                  className="rounded-[14px] border border-white/10 bg-[#0F1115] p-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-bold text-[#F4F6FB]">{goal.title}</h4>
                      <p className="mt-0.5 font-mono text-[10.5px] text-[#9AA4B2]">
                        Target: {goal.targetCount} {goal.unit} · Due {goal.dueDate}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onUpdateGoalProgress(goal.id, -1)}
                        aria-label="Decrease progress"
                        className="sf-focus grid size-7 cursor-pointer place-items-center rounded-md border border-white/15 text-[#9AA4B2] hover:text-white"
                      >
                        <Minus className="size-3.5" />
                      </button>
                      <span className="min-w-[44px] text-center font-mono text-xs font-bold text-[#38BDF8]">
                        {mine}/{goal.targetCount}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateGoalProgress(goal.id, 1)}
                        aria-label="Increase progress"
                        className="sf-focus grid size-7 cursor-pointer place-items-center rounded-md border border-[#38BDF8]/50 bg-[#38BDF8]/15 text-[#38BDF8] hover:bg-[#38BDF8]/25"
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
                            <span className="truncate text-[#9AA4B2]">
                              {mem.displayName.split(' ')[0]}
                            </span>
                            <span className="font-mono text-[#F4F6FB]">{pct}%</span>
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
            })
          )}
        </div>
      </div>
    </div>
  )
}
