'use client'

import { useEffect, useState } from 'react'
import { StudyForgeHero } from '@/components/ui/study-forge-hero'
import type {
  StudyForgeCategory,
  StudyForgeModuleTile,
  StudyForgePreset,
} from '@/components/ui/study-forge-hero'
import { ScrollProgressBar, ScrollReveal } from '@/components/ui/scroll-effects'
import { StudyWorkspace } from '@/components/room/StudyWorkspace'
import type { ModuleId } from '@/lib/types'

const CATEGORIES: Record<string, StudyForgeCategory> = {
  dsa: {
    label: 'DSA Sprint',
    icon: 'code',
    href: '#workspace',
    blurb: 'LeetCode & Codeforces progress with friends',
  },
  webdev: {
    label: 'Web Dev',
    icon: 'layers',
    href: '#workspace',
    blurb: 'Full-stack playlists, notes & collaborative sketching',
  },
  exams: {
    label: 'Exam Prep',
    icon: 'book',
    href: '#workspace',
    blurb: 'Shared revision goals & synced Pomodoro sprints',
  },
  sync: {
    label: 'Leaderboard',
    icon: 'compare',
    href: '#workspace',
    blurb: 'Side-by-side peer comparison',
  },
}

const MODULES: StudyForgeModuleTile[] = [
  {
    id: 'youtube',
    name: 'YouTube Checklists',
    category: 'dsa',
    stat: 'Shared progress',
    description: 'Turn any YouTube playlist into a checklist everyone tracks together.',
    icon: 'youtube',
  },
  {
    id: 'chat',
    name: 'Group Chat',
    category: 'dsa',
    stat: 'Real-time',
    description: 'Message friends inside your room with live milestone updates.',
    icon: 'chat',
  },
  {
    id: 'goals',
    name: 'Shared Goals',
    category: 'exams',
    stat: 'Daily & weekly',
    description: 'Set group targets and track completion side by side.',
    icon: 'goals',
  },
  {
    id: 'compare',
    name: 'Peer Comparison',
    category: 'sync',
    stat: 'Head-to-head',
    description: 'Compare lecture counts, streaks, and coding stats across friends.',
    icon: 'compare',
  },
  {
    id: 'leetcode',
    name: 'LeetCode & CF',
    category: 'sync',
    stat: 'Live profiles',
    description: 'Link handles to show Easy, Medium, Hard counts and ratings.',
    icon: 'leetcode',
  },
  {
    id: 'pomodoro',
    name: 'Synced Pomodoro',
    category: 'exams',
    stat: '25 / 50 min',
    description: 'Study in synced focus sprints with your friends.',
    icon: 'pomodoro',
  },
  {
    id: 'whiteboard',
    name: 'Whiteboard',
    category: 'webdev',
    stat: 'Dot-grid canvas',
    description: 'Sketch diagrams, trees, and notes together in real time.',
    icon: 'whiteboard',
  },
  {
    id: 'ai',
    name: 'AI Study Buddy',
    category: 'exams',
    stat: 'Instant help',
    description: 'Ask for explanations, quick quizzes, summaries, or hints.',
    icon: 'ai',
  },
  {
    id: 'streaks',
    name: 'Streaks & Badges',
    category: 'dsa',
    stat: 'Keep momentum',
    description: 'Celebrate daily streaks and finished playlists together.',
    icon: 'streaks',
  },
]

const PRESETS: StudyForgePreset[] = [
  {
    id: 'all',
    label: 'All Tools',
    icon: 'layout-grid',
    modules: ['youtube', 'chat', 'goals', 'compare', 'leetcode', 'pomodoro', 'whiteboard', 'ai', 'streaks'],
    title: ['Track Every', 'Lecture', 'Together.'],
  },
  {
    id: 'dsa',
    label: 'DSA Sprint',
    icon: 'code',
    modules: ['youtube', 'compare', 'leetcode', 'pomodoro', 'streaks'],
    title: ['Compare', 'LeetCode', 'Side by Side.'],
  },
  {
    id: 'webdev',
    label: 'Web Dev',
    icon: 'layers',
    modules: ['youtube', 'chat', 'goals', 'whiteboard', 'ai'],
    title: ['Build And', 'Learn Skills', 'Together.'],
  },
  {
    id: 'exam',
    label: 'Exam Prep',
    icon: 'timer',
    modules: ['youtube', 'goals', 'pomodoro', 'ai', 'streaks'],
    title: ['Focus In', 'Synced', 'Sprints.'],
  },
]

export default function HomePage() {
  const [selectedModules, setSelectedModules] = useState<ModuleId[]>(PRESETS[0].modules)
  const [searchFilter, setSearchFilter] = useState('')
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showJoinModal, setShowJoinModal] = useState(false)
  const [showAuthModal, setShowAuthModal] = useState(false)
  const [accountLabel, setAccountLabel] = useState<string | null>(null)
  const [accountSignedIn, setAccountSignedIn] = useState(false)
  const [focusActive, setFocusActive] = useState(false)
  const [pendingInviteCode, setPendingInviteCode] = useState<string | null>(null)

  // Read ?invite=CODE from host's shared link, prefill Join modal, and clean URL bar
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      const params = new URLSearchParams(window.location.search)
      const raw = params.get('invite')?.trim().toUpperCase()
      if (raw && /^[A-Z2-9]{6,12}$/.test(raw)) {
        setPendingInviteCode(raw)
        setShowJoinModal(true)
        params.delete('invite')
        const qs = params.toString()
        window.history.replaceState({}, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`)
      }
    })
    return () => cancelAnimationFrame(raf)
  }, [])

  return (
    <main className="min-h-dvh bg-black text-[#F4F6FB]">
      <ScrollProgressBar />
      <StudyForgeHero
        brand={{ name: 'StudyForge', href: '#top' }}
        categories={CATEGORIES}
        categoryOrder={['dsa', 'webdev', 'exams', 'sync']}
        modules={MODULES}
        presets={PRESETS}
        defaultPreset="all"
        focusActive={focusActive}
        accountLabel={accountLabel}
        accountSignedIn={accountSignedIn}
        onCreateRoom={(mods) => {
          setSelectedModules(mods)
          setShowCreateModal(true)
        }}
        onOpenJoinModal={() => setShowJoinModal(true)}
        onOpenAuthModal={() => setShowAuthModal(true)}
        onSearchQuery={setSearchFilter}
      />

      <StudyWorkspace
        initialModules={selectedModules}
        searchFilter={searchFilter}
        showCreateModal={showCreateModal}
        showJoinModal={showJoinModal}
        showAuthModal={showAuthModal}
        pendingInviteCode={pendingInviteCode}
        onCloseCreateModal={() => setShowCreateModal(false)}
        onCloseJoinModal={() => setShowJoinModal(false)}
        onCloseAuthModal={() => setShowAuthModal(false)}
        onOpenCreateModal={() => setShowCreateModal(true)}
        onOpenJoinModal={() => setShowJoinModal(true)}
        onOpenAuthModal={() => setShowAuthModal(true)}
        onAccountChange={(label, signedIn) => {
          setAccountLabel(label)
          setAccountSignedIn(signedIn)
        }}
        onClearPendingInvite={() => setPendingInviteCode(null)}
        onFocusStateChange={setFocusActive}
      />

      <ScrollReveal delay={0.05}>
        <footer className="border-t border-white/10 px-5 py-6 text-center font-mono text-[11px] text-[#9AA4B2]">
          StudyForge · Study Together, Stay Ahead
        </footer>
      </ScrollReveal>
    </main>
  )
}
