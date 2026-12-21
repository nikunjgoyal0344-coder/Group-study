'use client'

import { useEffect, useState } from 'react'
import { Loader2, Pause, Play, RotateCcw, Sparkles, Timer, Users } from 'lucide-react'
import type { StudyMember } from '@/lib/types'

interface Props {
  members: StudyMember[]
  onFocusStateChange: (running: boolean) => void
  onFocusComplete: (minutes: number) => void
}

const MODES = {
  focus: { label: 'Focus 25m', sec: 25 * 60 },
  deep: { label: 'Deep 50m', sec: 50 * 60 },
  break: { label: 'Break 5m', sec: 5 * 60 },
} as const

export function PomodoroAndBuddyPanel({
  members,
  onFocusStateChange,
  onFocusComplete,
}: Props) {
  const [modeKey, setModeKey] = useState<keyof typeof MODES>('focus')
  const [secondsLeft, setSecondsLeft] = useState<number>(MODES.focus.sec)
  const [running, setRunning] = useState(false)

  // AI Study Buddy
  const [prompt, setPrompt] = useState('')
  const [aiMode, setAiMode] = useState<'explain' | 'quiz' | 'summary' | 'hint'>('explain')
  const [aiLoading, setAiLoading] = useState(false)
  const [aiAnswer, setAiAnswer] = useState<string | null>(null)
  const [aiMeta, setAiMeta] = useState<string | null>(null)
  const [aiError, setAiError] = useState<string | null>(null)

  useEffect(() => {
    onFocusStateChange(running)
  }, [running, onFocusStateChange])

  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false)
          if (modeKey !== 'break') {
            onFocusComplete(Math.round(MODES[modeKey].sec / 60))
          }
          try {
            const ctx = new AudioContext()
            const osc = ctx.createOscillator()
            osc.type = 'sine'
            osc.frequency.value = 587
            osc.connect(ctx.destination)
            osc.start()
            osc.stop(ctx.currentTime + 0.25)
          } catch {
            // Audio optional
          }
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [running, modeKey, onFocusComplete])

  const switchMode = (k: keyof typeof MODES) => {
    setRunning(false)
    setModeKey(k)
    setSecondsLeft(MODES[k].sec)
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0')
  const ss = String(secondsLeft % 60).padStart(2, '0')
  const pct = Math.round(((MODES[modeKey].sec - secondsLeft) / MODES[modeKey].sec) * 100)

  const handleAskBuddy = async (e: React.FormEvent) => {
    e.preventDefault()
    if (prompt.trim().length < 3) return
    setAiLoading(true)
    setAiError(null)
    try {
      const res = await fetch('/api/ai/study-buddy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: prompt.trim(), mode: aiMode }),
      })
      const data = await res.json()
      if (!res.ok) {
        setAiError(data.error ?? 'AI request failed.')
        return
      }
      setAiAnswer(data.answer)
      setAiMeta(
        `${data.source === 'demo' ? 'Demo fallback' : 'Gemini Live'} · ${data.remainingQuota} req left/hr`
      )
    } catch {
      setAiError('Network error while contacting AI Study Buddy.')
    } finally {
      setAiLoading(false)
    }
  }

  const focusingNow = members.filter((m) => m.isFocusing || running && m.role === 'owner')

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* Synced Group Pomodoro Timer */}
      <div className="sf-card flex flex-col justify-between p-5 lg:col-span-5">
        <div>
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#F5F3EF]">
              <Timer className="size-4 text-[#FF814D]" />
              Synced Group Pomodoro
            </h3>
            <span className="font-mono text-[10px] text-[#AAA7A3]">
              Server-timestamp ready
            </span>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            {(Object.keys(MODES) as Array<keyof typeof MODES>).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => switchMode(k)}
                className={`sf-focus cursor-pointer rounded-[10px] border py-1.5 text-xs font-semibold transition-colors ${
                  modeKey === k
                    ? 'border-[#FF814D] bg-[#FF814D] text-[#141414]'
                    : 'border-white/15 bg-[#141414] text-[#F5F3EF]'
                }`}
              >
                {MODES[k].label}
              </button>
            ))}
          </div>

          <div className="my-7 text-center">
            <div className="font-mono text-6xl font-bold tracking-tight text-[#F5F3EF] tabular-nums">
              {mm}:{ss}
            </div>
            <div className="mx-auto mt-4 h-2 w-full max-w-[260px] overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-[#FF814D] transition-all duration-500"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              className="sf-focus inline-flex h-11 cursor-pointer items-center gap-2 rounded-[12px] bg-[#FF814D] px-6 text-sm font-bold text-[#141414] hover:bg-[#F26A33]"
            >
              {running ? <Pause className="size-4" /> : <Play className="size-4" />}
              {running ? 'Pause sprint' : 'Start sprint'}
            </button>
            <button
              type="button"
              onClick={() => {
                setRunning(false)
                setSecondsLeft(MODES[modeKey].sec)
              }}
              aria-label="Reset timer"
              className="sf-focus grid size-11 cursor-pointer place-items-center rounded-[12px] border border-white/15 text-[#AAA7A3] hover:text-white"
            >
              <RotateCcw className="size-4" />
            </button>
          </div>
        </div>

        <div className="mt-6 rounded-[12px] border border-white/10 bg-[#141414] p-3">
          <p className="flex items-center gap-1.5 font-mono text-[10px] tracking-wider text-[#AAA7A3] uppercase">
            <Users className="size-3.5 text-[#FF814D]" />
            Focusing right now ({focusingNow.length})
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {focusingNow.map((m) => (
              <span
                key={m.id}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-2.5 py-1 text-xs text-[#F5F3EF]"
              >
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: m.avatarColor }}
                />
                {m.displayName.split(' ')[0]}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* AI Study Buddy (Quota-guarded & Prompt-isolated) */}
      <div className="sf-card flex flex-col p-5 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#F5F3EF]">
              <Sparkles className="size-4 text-[#FF814D]" />
              AI Study Buddy
            </h3>
            <p className="mt-0.5 text-xs text-[#AAA7A3]">
              Server-only API key, 20 req/hr quota, plain-text sanitized output, zero DB tool access.
            </p>
          </div>
        </div>

        <div className="mt-3.5 flex flex-wrap gap-1.5">
          {(['explain', 'quiz', 'summary', 'hint'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setAiMode(m)}
              className={`sf-focus cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold capitalize ${
                aiMode === m
                  ? 'border-[#FF814D] bg-[#FF814D] text-[#141414]'
                  : 'border-white/15 bg-[#141414] text-[#AAA7A3] hover:text-white'
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        <form onSubmit={handleAskBuddy} className="mt-3 space-y-2.5">
          <textarea
            rows={3}
            maxLength={1500}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask about Dijkstra, DP memoization, OS deadlocks, TCP 3-way handshake..."
            className="sf-focus w-full resize-none rounded-[12px] border border-white/15 bg-[#141414] p-3 text-sm text-[#F5F3EF] placeholder:text-[#AAA7A3]/60"
          />
          <button
            type="submit"
            disabled={aiLoading || prompt.trim().length < 3}
            className="sf-focus inline-flex cursor-pointer items-center gap-2 rounded-[10px] bg-[#FF814D] px-4 py-2 text-xs font-bold text-[#141414] hover:bg-[#F26A33] disabled:opacity-45"
          >
            {aiLoading ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Sparkles className="size-3.5" />
            )}
            Ask Study Buddy ({aiMode})
          </button>
        </form>

        {aiError && (
          <p className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {aiError}
          </p>
        )}

        <div className="mt-4 flex-1 rounded-[12px] border border-white/10 bg-[#141414] p-4">
          {aiAnswer ? (
            <>
              <pre className="font-sans text-sm leading-relaxed whitespace-pre-wrap text-[#F5F3EF]">
                {aiAnswer}
              </pre>
              {aiMeta && (
                <p className="mt-3 border-t border-white/10 pt-2 font-mono text-[10px] text-[#AAA7A3]">
                  {aiMeta}
                </p>
              )}
            </>
          ) : (
            <p className="text-xs text-[#AAA7A3]">
              Try typing &ldquo;Dijkstra vs Bellman-Ford&rdquo; and picking <strong className="text-[#F5F3EF]">Explain</strong> or <strong className="text-[#F5F3EF]">Quiz</strong>.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
