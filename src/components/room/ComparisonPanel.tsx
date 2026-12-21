'use client'

import { useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { BarChart3, Code2, Flame, Loader2, RefreshCw, Trophy, Users } from 'lucide-react'
import type { CodingStats, StudyMember, StudyPlaylist } from '@/lib/types'

interface Props {
  members: StudyMember[]
  playlists: StudyPlaylist[]
  currentUserId: string
  onUpdateCodingStats: (memberId: string, stats: CodingStats) => void
}

interface CompareRowProps {
  label: string
  aVal: number
  bVal: number
  aColor: string
  bColor: string
  suffix?: string
}

function CompareRow({ label, aVal, bVal, aColor, bColor, suffix = '' }: CompareRowProps) {
  const max = Math.max(aVal, bVal, 1)
  const aWins = aVal > bVal
  const bWins = bVal > aVal
  return (
    <div className="grid grid-cols-[1fr_110px_1fr] items-center gap-3 py-2.5">
      <div className="flex items-center justify-end gap-2.5">
        <div className="hidden h-2 w-full max-w-[140px] overflow-hidden rounded-full bg-white/10 sm:block">
          <div
            className="ml-auto h-full rounded-full transition-all"
            style={{ width: `${(aVal / max) * 100}%`, backgroundColor: aColor }}
          />
        </div>
        <span className={`font-mono text-sm font-bold ${aWins ? 'text-[#38BDF8]' : 'text-[#F4F6FB]'}`}>
          {aVal}
          {suffix}
        </span>
      </div>
      <span className="text-center font-mono text-[10.5px] tracking-wider text-[#9AA4B2] uppercase">
        {label}
      </span>
      <div className="flex items-center gap-2.5">
        <span className={`font-mono text-sm font-bold ${bWins ? 'text-[#38BDF8]' : 'text-[#F4F6FB]'}`}>
          {bVal}
          {suffix}
        </span>
        <div className="hidden h-2 w-full max-w-[140px] overflow-hidden rounded-full bg-white/10 sm:block">
          <div
            className="h-full rounded-full transition-all"
            style={{ width: `${(bVal / max) * 100}%`, backgroundColor: bColor }}
          />
        </div>
      </div>
    </div>
  )
}

export function ComparisonPanel({
  members,
  playlists,
  currentUserId,
  onUpdateCodingStats,
}: Props) {
  const [leftId, setLeftId] = useState(members[0]?.id ?? '')
  const [rightId, setRightId] = useState(members[1]?.id ?? members[0]?.id ?? '')
  const [platform, setPlatform] = useState<'leetcode' | 'codeforces'>('leetcode')
  const [handle, setHandle] = useState(
    members.find((m) => m.id === currentUserId)?.coding.leetcode?.handle ?? ''
  )
  const [syncing, setSyncing] = useState(false)
  const [syncMsg, setSyncMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  const totalVideos = playlists.reduce((acc, p) => acc + p.items.length, 0)
  const videosDoneFor = (uid: string) =>
    playlists.reduce(
      (acc, p) => acc + p.items.filter((i) => i.completedBy.includes(uid)).length,
      0
    )

  const left = members.find((m) => m.id === leftId) ?? members[0]
  const right = members.find((m) => m.id === rightId) ?? members[1] ?? members[0]

  const chartData = members.map((mem) => ({
    name: mem.displayName.split(' ')[0],
    Easy: mem.coding.leetcode?.easySolved ?? 0,
    Medium: mem.coding.leetcode?.mediumSolved ?? 0,
    Hard: mem.coding.leetcode?.hardSolved ?? 0,
  }))

  const ranked = [...members].sort((a, b) => {
    const scoreA =
      (totalVideos ? (videosDoneFor(a.id) / totalVideos) * 100 : 0) +
      (a.coding.leetcode?.totalSolved ?? 0) * 0.25 +
      a.streakDays * 2
    const scoreB =
      (totalVideos ? (videosDoneFor(b.id) / totalVideos) * 100 : 0) +
      (b.coding.leetcode?.totalSolved ?? 0) * 0.25 +
      b.streakDays * 2
    return scoreB - scoreA
  })

  const handleSync = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!handle.trim()) return
    setSyncing(true)
    setSyncMsg(null)
    try {
      const res = await fetch('/api/coding-stats/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform, handle: handle.trim() }),
      })
      const data = await res.json()
      if (!res.ok) {
        setSyncMsg({ kind: 'err', text: data.error ?? 'Could not sync stats.' })
        return
      }
      onUpdateCodingStats(currentUserId, data.stats)
      setSyncMsg({
        kind: 'ok',
        text: `Updated ${data.stats.handle} (${platform}): ${data.stats.totalSolved} solved.`,
      })
    } catch {
      setSyncMsg({ kind: 'err', text: 'Could not sync right now. Please try again.' })
    } finally {
      setSyncing(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="sf-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-[#F4F6FB]">
              <BarChart3 className="size-5 text-[#38BDF8]" />
              Person-to-Person Comparison
            </h3>
            <p className="mt-0.5 text-xs text-[#9AA4B2]">
              Compare progress across lectures, streaks, LeetCode, and Codeforces.
            </p>
          </div>
          {members.length >= 2 && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={leftId}
                onChange={(e) => setLeftId(e.target.value)}
                className="sf-focus rounded-[10px] border border-white/15 bg-[#000000] px-3 py-1.5 text-xs font-semibold text-[#F4F6FB]"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.displayName}
                  </option>
                ))}
              </select>
              <span className="font-mono text-xs text-[#9AA4B2]">vs</span>
              <select
                value={rightId}
                onChange={(e) => setRightId(e.target.value)}
                className="sf-focus rounded-[10px] border border-white/15 bg-[#000000] px-3 py-1.5 text-xs font-semibold text-[#F4F6FB]"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.displayName}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {members.length < 2 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <Users className="size-7 text-[#38BDF8]/70" />
            <p className="mt-2.5 text-sm font-semibold text-[#F4F6FB]">
              Invite at least one friend to compare side by side
            </p>
            <p className="mt-1 text-xs text-[#9AA4B2]">
              Share your room invite link so your friends can join and sync their stats.
            </p>
          </div>
        ) : (
          left &&
          right && (
            <div className="mt-4 divide-y divide-white/[0.06]">
              <CompareRow
                label="Lectures"
                aVal={videosDoneFor(left.id)}
                bVal={videosDoneFor(right.id)}
                aColor={left.avatarColor}
                bColor={right.avatarColor}
              />
              <CompareRow
                label="Playlist %"
                aVal={totalVideos ? Math.round((videosDoneFor(left.id) / totalVideos) * 100) : 0}
                bVal={totalVideos ? Math.round((videosDoneFor(right.id) / totalVideos) * 100) : 0}
                aColor={left.avatarColor}
                bColor={right.avatarColor}
                suffix="%"
              />
              <CompareRow
                label="LeetCode"
                aVal={left.coding.leetcode?.totalSolved ?? 0}
                bVal={right.coding.leetcode?.totalSolved ?? 0}
                aColor={left.avatarColor}
                bColor={right.avatarColor}
              />
              <CompareRow
                label="LC Medium"
                aVal={left.coding.leetcode?.mediumSolved ?? 0}
                bVal={right.coding.leetcode?.mediumSolved ?? 0}
                aColor={left.avatarColor}
                bColor={right.avatarColor}
              />
              <CompareRow
                label="LC Hard"
                aVal={left.coding.leetcode?.hardSolved ?? 0}
                bVal={right.coding.leetcode?.hardSolved ?? 0}
                aColor={left.avatarColor}
                bColor={right.avatarColor}
              />
              <CompareRow
                label="CF Rating"
                aVal={left.coding.codeforces?.rating ?? 0}
                bVal={right.coding.codeforces?.rating ?? 0}
                aColor={left.avatarColor}
                bColor={right.avatarColor}
              />
              <CompareRow
                label="Streak"
                aVal={left.streakDays}
                bVal={right.streakDays}
                aColor={left.avatarColor}
                bColor={right.avatarColor}
                suffix="d"
              />
            </div>
          )
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="sf-card p-5 lg:col-span-7">
          <h4 className="mb-3 text-sm font-bold text-[#F4F6FB]">
            LeetCode Difficulty Breakdown
          </h4>
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                <XAxis dataKey="name" stroke="#9AA4B2" fontSize={12} />
                <YAxis stroke="#9AA4B2" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0A0A0D',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: 12,
                    color: '#F4F6FB',
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Easy" stackId="lc" fill="#34D399" />
                <Bar dataKey="Medium" stackId="lc" fill="#60A5FA" />
                <Bar dataKey="Hard" stackId="lc" fill="#A78BFA" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="sf-card flex flex-col justify-between p-5 lg:col-span-5">
          <div>
            <h4 className="flex items-center gap-2 text-sm font-bold text-[#F4F6FB]">
              <Code2 className="size-4 text-[#38BDF8]" />
              Link Coding Profile
            </h4>
            <p className="mt-1 text-xs text-[#9AA4B2]">
              Connect your LeetCode or Codeforces username to appear on the group leaderboard.
            </p>
            <form onSubmit={handleSync} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {(['leetcode', 'codeforces'] as const).map((plat) => (
                  <button
                    key={plat}
                    type="button"
                    onClick={() => {
                      setPlatform(plat)
                      const me = members.find((m) => m.id === currentUserId)
                      setHandle(me?.coding[plat]?.handle ?? '')
                    }}
                    className={`sf-focus cursor-pointer rounded-[10px] border py-2 text-xs font-bold capitalize transition-colors ${
                      platform === plat
                        ? 'border-[#38BDF8] bg-[#38BDF8] text-[#08121F]'
                        : 'border-white/15 bg-[#000000] text-[#F4F6FB]'
                    }`}
                  >
                    {plat}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                maxLength={39}
                placeholder={`Your ${platform} username`}
                className="sf-focus w-full rounded-[10px] border border-white/15 bg-[#000000] px-3 py-2 font-mono text-xs text-[#F4F6FB]"
              />
              <button
                type="submit"
                disabled={syncing || !handle.trim()}
                className="sf-focus inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[#38BDF8] py-2.5 text-xs font-bold text-[#08121F] hover:bg-[#0EA5E9] disabled:opacity-45"
              >
                {syncing ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="size-3.5" />
                )}
                Sync {platform}
              </button>
            </form>
            {syncMsg && (
              <p
                className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
                  syncMsg.kind === 'ok'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-red-500/30 bg-red-500/10 text-red-300'
                }`}
              >
                {syncMsg.text}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="sf-card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-white/10 px-5 py-3.5">
          <Trophy className="size-4 text-[#38BDF8]" />
          <h4 className="text-sm font-bold text-[#F4F6FB]">Group Leaderboard</h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 bg-[#000000] font-mono text-[10px] tracking-wider text-[#9AA4B2] uppercase">
              <tr>
                <th className="px-5 py-3">#</th>
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Lectures</th>
                <th className="px-4 py-3">LeetCode</th>
                <th className="px-4 py-3">Codeforces</th>
                <th className="px-4 py-3">Streak</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {ranked.map((mem, idx) => {
                const done = videosDoneFor(mem.id)
                const pct = totalVideos ? Math.round((done / totalVideos) * 100) : 0
                return (
                  <tr key={mem.id} className="hover:bg-white/[0.02]">
                    <td className="px-5 py-3 font-mono font-bold text-[#38BDF8]">{idx + 1}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="grid size-7 shrink-0 place-items-center rounded-full text-[10px] font-bold text-[#08121F]"
                          style={{ backgroundColor: mem.avatarColor }}
                        >
                          {mem.initials}
                        </span>
                        <div>
                          <span className="block font-semibold text-[#F4F6FB]">
                            {mem.displayName}
                          </span>
                          <span className="font-mono text-[10px] text-[#9AA4B2]">
                            {mem.coding.leetcode?.handle ? `@${mem.coding.leetcode.handle}` : 'Not linked'}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono">
                      {done}/{totalVideos} ({pct}%)
                    </td>
                    <td className="px-4 py-3 font-mono">
                      {mem.coding.leetcode?.totalSolved ?? 0}
                    </td>
                    <td className="px-4 py-3 font-mono">
                      {mem.coding.codeforces?.rating ?? 0}
                    </td>
                    <td className="px-4 py-3 font-mono">
                      <span className="inline-flex items-center gap-1 text-[#38BDF8]">
                        <Flame className="size-3.5" />
                        {mem.streakDays}d
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
