'use client'

import { useState } from 'react'
import { StudyForgeHero } from '@/components/ui/study-forge-hero'
import type { StudyForgeCategory, StudyForgeModuleTile, StudyForgePreset } from '@/components/ui/study-forge-hero'
import { StudyWorkspace } from '@/components/room/StudyWorkspace'
import type { ModuleId } from '@/lib/types'

const CATEGORIES: Record<string, StudyForgeCategory> = {
  dsa: {
    label: 'DSA Sprint',
    icon: 'code',
    href: '#workspace',
    blurb: 'Striver A2Z, LeetCode & Codeforces tracking',
  },
  webdev: {
    label: 'Web Dev',
    icon: 'layers',
    href: '#workspace',
    blurb: 'Full-stack playlists, builds & code reviews',
  },
  exams: {
    label: 'Exam Prep',
    icon: 'book',
    href: '#workspace',
    blurb: 'OS, DBMS, CN revision goals & Pomodoro sprints',
  },
  sync: {
    label: 'Coding Sync',
    icon: 'compare',
    href: '#workspace',
    blurb: 'Side-by-side peer comparison & leaderboards',
  },
}

const MODULES: StudyForgeModuleTile[] = [
  {
    id: 'youtube',
    name: 'YouTube Checklists',
    category: 'dsa',
    stat: 'Auto-import',
    accent: '#FF814D',
    description: 'Paste any playlist URL to turn videos into personal checkmarks.',
    icon: 'youtube',
  },
  {
    id: 'chat',
    name: 'Group Chat',
    category: 'dsa',
    stat: 'XSS-safe live',
    accent: '#38BDF8',
    description: 'Real-time friend chat with automatic lecture milestone posts.',
    icon: 'chat',
  },
  {
    id: 'goals',
    name: 'Shared Goals',
    category: 'exams',
    stat: 'Daily & weekly',
    accent: '#34D399',
    description: 'Set collective targets and track every member bar side by side.',
    icon: 'goals',
  },
  {
    id: 'compare',
    name: 'Peer Comparison',
    category: 'sync',
    stat: 'Head-to-head',
    accent: '#FBBF24',
    description: 'Compare playlist %, hours, streaks & solved counts per friend.',
    icon: 'compare',
  },
  {
    id: 'leetcode',
    name: 'LeetCode & CF',
    category: 'sync',
    stat: 'Cached sync',
    accent: '#FF814D',
    description: 'Link handles for Easy/Med/Hard solved counts & contest ratings.',
    icon: 'leetcode',
  },
  {
    id: 'pomodoro',
    name: 'Synced Pomodoro',
    category: 'exams',
    stat: '25 / 50 min',
    accent: '#A78BFA',
    description: 'Shared focus sprints showing who is grinding live right now.',
    icon: 'pomodoro',
  },
  {
    id: 'whiteboard',
    name: 'Whiteboard',
    category: 'webdev',
    stat: 'Safe PNG',
    accent: '#38BDF8',
    description: 'Sketch trees, graphs, and diagrams on a shared dot-grid canvas.',
    icon: 'whiteboard',
  },
  {
    id: 'ai',
    name: 'AI Study Buddy',
    category: 'exams',
    stat: 'Quota-guarded',
    accent: '#FF814D',
    description: 'Instant explanations, quizzes, summaries & progressive hints.',
    icon: 'ai',
  },
  {
    id: 'streaks',
    name: 'Streaks & Badges',
    category: 'dsa',
    stat: 'Confetti 🎉',
    accent: '#34D399',
    description: 'Daily streaks and milestone celebrations to keep everyone going.',
    icon: 'streaks',
  },
]

const PRESETS: StudyForgePreset[] = [
  {
    id: 'dsa',
    label: 'DSA Sprint',
    icon: 'code',
    modules: ['youtube', 'compare', 'leetcode', 'pomodoro', 'streaks'],
    title: ['Compare', 'LeetCode', 'Side by Side.'],
  },
  {
    id: 'all',
    label: 'All Modules',
    icon: 'layout-grid',
    modules: ['youtube', 'chat', 'goals', 'compare', 'leetcode', 'pomodoro', 'whiteboard', 'ai', 'streaks'],
    title: ['Track Every', 'Lecture', 'Together.'],
  },
  {
    id: 'webdev',
    label: 'Web Dev',
    icon: 'layers',
    modules: ['youtube', 'chat', 'goals', 'whiteboard', 'ai'],
    title: ['Build And', 'Ship Skills', 'Together.'],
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
  const [enabledModules, setEnabledModules] = useState<ModuleId[]>(PRESETS[1].modules)
  const [searchFilter, setSearchFilter] = useState('')
  const [showJoinModal, setShowJoinModal] = useState(false)
  const [showSecurityModal, setShowSecurityModal] = useState(false)
  const [focusActive, setFocusActive] = useState(false)

  return (
    <main className="min-h-dvh bg-[#141414] text-[#F5F3EF]">
      <StudyForgeHero
        brand={{ name: 'StudyForge', href: '#top' }}
        categories={CATEGORIES}
        categoryOrder={['dsa', 'webdev', 'exams', 'sync']}
        modules={MODULES}
        presets={PRESETS}
        defaultPreset="all"
        focusActive={focusActive}
        onLaunchRoom={(mods) => setEnabledModules(mods)}
        onOpenJoinModal={() => setShowJoinModal(true)}
        onOpenSecurityModal={() => setShowSecurityModal(true)}
        onSearchQuery={setSearchFilter}
      />

      <StudyWorkspace
        enabledModules={enabledModules}
        searchFilter={searchFilter}
        showJoinModal={showJoinModal}
        showSecurityModal={showSecurityModal}
        onCloseJoinModal={() => setShowJoinModal(false)}
        onCloseSecurityModal={() => setShowSecurityModal(false)}
        onFocusStateChange={setFocusActive}
      />

      <footer className="border-t border-white/10 px-5 py-6 text-center font-mono text-[11px] text-[#AAA7A3]">
        StudyForge · Private College Study Platform · Next.js + Supabase RLS + Defense-in-Depth Security (Non-commercial)
      </footer>
    </main>
  )
}
