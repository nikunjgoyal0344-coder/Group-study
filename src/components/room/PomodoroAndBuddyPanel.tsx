'use client'

import { useEffect, useState } from 'react'
import { Loader2, Pause, Play, RotateCcw, Sparkles, Timer, Users } from 'lucide-react'
import type { StudyMember } from '@/lib/types'

export interface FocusSessionState {
  mode: 'focus' | 'short_break' | 'long_break'
  durationSec: number
  remainingSec: number
  status: 'idle' | 'running' | 'paused'
  startedAt: string | null
}

interface Props {
  members: StudyMember[]
  onlineFocusingIds: string[]
  session: FocusSessionState
  onSessionUpdate: (next: FocusSessionState) => void
  onFocusStateChange: (running: boolean) => void
  onFocusComplete: (minutes: number) => void
}

const MODES: Record<FocusSessionState['mode'], { label: string; sec: number }> = {
  focus: { label: 'Focus 25m', sec: 25 * 60 },
  long_break: { label: 'Deep 50m', sec: 50 * 60 },
  short_break: { label: 'Break 5m', sec: 5 * 60 },
}

export function PomodoroAndBuddyPanel({
  members,
  onlineFocusingIds,
  session,
  onSessionUpdate,
  onFocusStateChange,
  onFocusComplete,
}: Props) {
  const [tickNow, setTickNow] = useState(() => Date.now())
  const [prompt, setPrompt] = useState('')
  const [aiMode, setAiMode] = useState<'explain' | 'quiz' | 'summary' | 'hint'>('explain')
  const [aiLoading, setAiLoading] = useState(false)
  const [aiAnswer, setAiAnswer] = useState<string | null>(null)
  const [aiError, setAiError] = useState<string | null>(null)

  const running = session.status === 'running'
  const elapsed =
    running && session.startedAt
      ? Math.max(0, Math.floor((tickNow - new Date(session.startedAt).getTime()) / 1000))
      : 0
  const secondsLeft = Math.max(0, session.remainingSec - elapsed)

  useEffect(() => {
    onFocusStateChange(running)
  }, [running, onFocusStateChange])

  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => {
      const now = Date.now()
      setTickNow(now)
      const left =
        session.startedAt
          ? Math.max(0, session.remainingSec - Math.floor((now - new Date(session.startedAt).getTime()) / 1000))
          : session.remainingSec
      if (left <= 0) {
        onSessionUpdate({
          ...session,
          status: 'idle',
          startedAt: null,
          remainingSec: MODES[session.mode].sec,
        })
        if (session.mode !== 'short_break') {
          onFocusComplete(Math.round(session.durationSec / 60))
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
      }
    }, 1000)
    return () => window.clearInterval(timer)
  }, [running, session, onSessionUpdate, onFocusComplete])

  const switchMode = (m: FocusSessionState['mode']) => {
    onSessionUpdate({
      mode: m,
      durationSec: MODES[m].sec,
      remainingSec: MODES[m].sec,
      status: 'idle',
      startedAt: null,
    })
  }

  const toggleRun = () => {
    if (running) {
      onSessionUpdate({
        ...session,
        status: 'paused',
        remainingSec: secondsLeft,
        startedAt: null,
      })
    } else {
      setTickNow(Date.now())
      onSessionUpdate({
        ...session,
        status: 'running',
        remainingSec: secondsLeft > 0 ? secondsLeft : session.durationSec,
        startedAt: new Date().toISOString(),
      })
    }
  }

  const resetTimer = () => {
    onSessionUpdate({
      ...session,
      status: 'idle',
      remainingSec: MODES[session.mode].sec,
      startedAt: null,
    })
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0')
  const ss = String(secondsLeft % 60).padStart(2, '0')
  const pct = Math.min(100, Math.round(((session.durationSec - secondsLeft) / Math.max(session.durationSec, 1)) * 100))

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
        setAiError(data.error ?? 'Could not get an answer right now.')
        return
      }
      setAiAnswer(data.answer)
    } catch {
      setAiError('Unable to reach Study Buddy right now.')
    } finally {
      setAiLoading(false)
    }
  }

  const focusingNow = members.filter((m) => onlineFocusingIds.includes(m.id))

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      <div className="sf-card flex flex-col justify-between p-5 lg:col-span-5">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#F4F6FB]">
            <Timer className="size-4 text-[#38BDF8]" />
            Group Pomodoro Timer
          </h3>

          <div className="mt-4 grid grid-cols-3 gap-2">
            {(Object.keys(MODES) as Array<FocusSessionState['mode']>).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => switchMode(k)}
                className={`sf-focus cursor-pointer rounded-[10px] border py-1.5 text-xs font-semibold transition-colors ${
                  session.mode === k
                    ? 'border-[#38BDF8] bg-[#38BDF8] text-[#08121F]'
                    : 'border-white/15 bg-[#000000] text-[#F4F6FB]'
                }`}
              >
                {MODES[k].label}
              </button>
            ))}
          </div>

          <div className="my-7 text-center">
            <div className="font-mono text-6xl font-bold tracking-tight text-[#F4F6FB] tabular-nums">
              {mm}:{ss}
            </div>
            <div className="mx-auto mt-4 h-2 w-full max-w-[260px] overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-[#38BDF8] transition-all duration-500"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={toggleRun}
              className="sf-focus inline-flex h-11 cursor-pointer items-center gap-2 rounded-[12px] bg-[#38BDF8] px-6 text-sm font-bold text-[#08121F] hover:bg-[#0EA5E9]"
            >
              {running ? <Pause className="size-4" /> : <Play className="size-4" />}
              {running ? 'Pause' : 'Start sprint'}
            </button>
            <button
              type="button"
              onClick={resetTimer}
              aria-label="Reset timer"
              className="sf-focus grid size-11 cursor-pointer place-items-center rounded-[12px] border border-white/15 text-[#9AA4B2] hover:text-white"
            >
              <RotateCcw className="size-4" />
            </button>
          </div>
        </div>

        <div className="mt-6 rounded-[12px] border border-white/10 bg-[#000000] p-3">
          <p className="flex items-center gap-1.5 font-mono text-[10px] tracking-wider text-[#9AA4B2] uppercase">
            <Users className="size-3.5 text-[#38BDF8]" />
            Focusing now ({focusingNow.length})
          </p>
          {focusingNow.length === 0 ? (
            <p className="mt-1.5 text-xs text-[#9AA4B2]">
              Start a sprint to study in sync with your group.
            </p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-2">
              {focusingNow.map((m) => (
                <span
                  key={m.id}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-2.5 py-1 text-xs text-[#F4F6FB]"
                >
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: m.avatarColor }}
                  />
                  {m.displayName.split(' ')[0]}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="sf-card flex flex-col p-5 lg:col-span-7">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#F4F6FB]">
            <Sparkles className="size-4 text-[#38BDF8]" />
            AI Study Buddy
          </h3>
          <p className="mt-0.5 text-xs text-[#9AA4B2]">
            Get quick explanations, practice quizzes, summaries, or hints on any topic.
          </p>
        </div>

        <div className="mt-3.5 flex flex-wrap gap-1.5">
          {(['explain', 'quiz', 'summary', 'hint'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setAiMode(m)}
              className={`sf-focus cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold capitalize ${
                aiMode === m
                  ? 'border-[#38BDF8] bg-[#38BDF8] text-[#08121F]'
                  : 'border-white/15 bg-[#000000] text-[#9AA4B2] hover:text-white'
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
            placeholder="Ask a question about a lecture or coding problem..."
            className="sf-focus w-full resize-none rounded-[12px] border border-white/15 bg-[#000000] p-3 text-sm text-[#F4F6FB] placeholder:text-[#9AA4B2]/60"
          />
          <button
            type="submit"
            disabled={aiLoading || prompt.trim().length < 3}
            className="sf-focus inline-flex cursor-pointer items-center gap-2 rounded-[10px] bg-[#38BDF8] px-4 py-2 text-xs font-bold text-[#08121F] hover:bg-[#0EA5E9] disabled:opacity-45"
          >
            {aiLoading ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
            Ask Study Buddy
          </button>
        </form>

        {aiError && (
          <p className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {aiError}
          </p>
        )}

        <div className="mt-4 flex-1 rounded-[12px] border border-white/10 bg-[#000000] p-4">
          {aiAnswer ? (
            <pre className="font-sans text-sm leading-relaxed whitespace-pre-wrap text-[#F4F6FB]">
              {aiAnswer}
            </pre>
          ) : (
            <p className="text-xs text-[#9AA4B2]">
              Your answer will appear here.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
