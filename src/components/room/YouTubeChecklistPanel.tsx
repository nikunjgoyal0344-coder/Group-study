'use client'

import { useState } from 'react'
import { Check, ExternalLink, ListChecks, Loader2, PlaySquare, Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatDuration } from '@/lib/types'
import type { StudyMember, StudyPlaylist } from '@/lib/types'

interface Props {
  roomId?: string
  playlists: StudyPlaylist[]
  members: StudyMember[]
  currentUserId: string
  searchFilter: string
  onToggleVideo: (playlistId: string, itemId: string) => void
  onImportPlaylist: (playlist: StudyPlaylist, note?: string) => void
  onRemovePlaylist: (playlistId: string) => void
}

export function YouTubeChecklistPanel({
  roomId,
  playlists,
  members,
  currentUserId,
  searchFilter,
  onToggleVideo,
  onImportPlaylist,
  onRemovePlaylist,
}: Props) {
  const [urlInput, setUrlInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [selectedPlaylistId, setSelectedPlaylistId] = useState(playlists[0]?.id ?? '')

  const activePlaylist =
    playlists.find((p) => p.id === selectedPlaylistId) ?? playlists[0]

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setNotice(null)
    if (!urlInput.trim()) return

    setLoading(true)
    try {
      const res = await fetch('/api/playlists/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urlOrId: urlInput.trim(), roomId }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error ?? 'Could not import playlist.')
        return
      }
      const newPlaylist: StudyPlaylist = {
        id: data.persistedId ?? `pl-${Date.now()}`,
        youtubePlaylistId: data.playlist.youtubePlaylistId,
        title: data.playlist.title,
        channelTitle: data.playlist.channelTitle,
        items: data.playlist.items.map(
          (item: {
            youtubeVideoId: string
            position: number
            title: string
            durationSec: number
            thumbnailUrl: string
          }, i: number) => ({
            id: `vid-${Date.now()}-${i}`,
            ...item,
            completedBy: [],
          })
        ),
      }
      onImportPlaylist(newPlaylist, data.note)
      setSelectedPlaylistId(newPlaylist.id)
      setUrlInput('')
      setNotice(
        data.note ?? `Imported ${newPlaylist.items.length} lectures from YouTube.`
      )
    } catch {
      setError('Network error while importing playlist.')
    } finally {
      setLoading(false)
    }
  }

  const filterLc = searchFilter.trim().toLowerCase()
  const filteredItems = activePlaylist
    ? activePlaylist.items.filter(
        (item) => !filterLc || item.title.toLowerCase().includes(filterLc)
      )
    : []

  const myDoneCount = activePlaylist
    ? activePlaylist.items.filter((i) => i.completedBy.includes(currentUserId)).length
    : 0
  const totalCount = activePlaylist?.items.length ?? 0
  const pct = totalCount > 0 ? Math.round((myDoneCount / totalCount) * 100) : 0
  const myDoneSec = activePlaylist
    ? activePlaylist.items
        .filter((i) => i.completedBy.includes(currentUserId))
        .reduce((acc, v) => acc + v.durationSec, 0)
    : 0
  const totalSec = activePlaylist
    ? activePlaylist.items.reduce((acc, v) => acc + v.durationSec, 0)
    : 0

  return (
    <div className="space-y-5">
      {/* YouTube Playlist Importer */}
      <div className="sf-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-[#F5F3EF]">
              <PlaySquare className="size-5 text-[#FF814D]" />
              YouTube Playlist → Shared Video Checklist
            </h3>
            <p className="mt-0.5 text-xs text-[#AAA7A3]">
              Paste any YouTube playlist URL or ID. Hostnames are allowlisted server-side (SSRF-safe).
            </p>
          </div>
        </div>

        <form onSubmit={handleImport} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
          <input
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            maxLength={300}
            placeholder="https://www.youtube.com/playlist?list=PL..."
            className="sf-focus flex-1 rounded-[12px] border border-white/15 bg-[#141414] px-3.5 py-2.5 text-sm text-[#F5F3EF] placeholder:text-[#AAA7A3]/60"
          />
          <button
            type="submit"
            disabled={loading || !urlInput.trim()}
            className="sf-focus inline-flex h-[42px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[12px] bg-[#FF814D] px-5 text-sm font-bold text-[#141414] transition-colors hover:bg-[#F26A33] disabled:opacity-45"
          >
            {loading ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
            Import checklist
          </button>
        </form>

        {error && (
          <p className="mt-2.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {error}
          </p>
        )}
        {notice && (
          <p className="mt-2.5 rounded-lg border border-[#FF814D]/30 bg-[#FF814D]/10 px-3 py-2 text-xs text-[#FFC29F]">
            {notice}
          </p>
        )}
      </div>

      {/* Playlist Selector Pills */}
      {playlists.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {playlists.map((pl) => (
            <button
              key={pl.id}
              type="button"
              onClick={() => setSelectedPlaylistId(pl.id)}
              className={cn(
                'sf-focus cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors',
                pl.id === activePlaylist?.id
                  ? 'border-[#FF814D] bg-[#FF814D] text-[#141414]'
                  : 'border-white/15 bg-[#1D1C1B] text-[#F5F3EF] hover:border-white/30'
              )}
            >
              {pl.title} ({pl.items.length})
            </button>
          ))}
        </div>
      )}

      {/* Active Playlist Progress + Video Items */}
      {activePlaylist && (
        <div className="sf-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <ListChecks className="size-4 text-[#FF814D]" />
                <h4 className="text-base font-bold text-[#F5F3EF]">{activePlaylist.title}</h4>
              </div>
              <p className="mt-1 font-mono text-xs text-[#AAA7A3]">
                {activePlaylist.channelTitle} · {myDoneCount}/{totalCount} lectures done ·{' '}
                {formatDuration(myDoneSec)} / {formatDuration(totalSec)}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <span className="font-mono text-2xl font-bold text-[#FF814D]">{pct}%</span>
                <span className="block text-[10px] tracking-wider text-[#AAA7A3] uppercase">
                  Your progress
                </span>
              </div>
              {playlists.length > 1 && (
                <button
                  type="button"
                  onClick={() => onRemovePlaylist(activePlaylist.id)}
                  aria-label="Remove playlist"
                  className="sf-focus grid size-9 cursor-pointer place-items-center rounded-lg border border-white/10 text-[#AAA7A3] hover:border-red-500/40 hover:text-red-400"
                >
                  <Trash2 className="size-4" />
                </button>
              )}
            </div>
          </div>

          {/* Your Progress Bar + Friend Comparison Mini-Bars */}
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {members.map((mem) => {
              const done = activePlaylist.items.filter((i) =>
                i.completedBy.includes(mem.id)
              ).length
              const mPct = totalCount > 0 ? Math.round((done / totalCount) * 100) : 0
              return (
                <div
                  key={mem.id}
                  className="rounded-[12px] border border-white/8 bg-[#141414] px-3 py-2.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="truncate font-semibold text-[#F5F3EF]">
                      {mem.displayName}
                    </span>
                    <span className="font-mono font-bold text-[#FF814D]">{mPct}%</span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${mPct}%`, backgroundColor: mem.avatarColor }}
                    />
                  </div>
                  <p className="mt-1 font-mono text-[10px] text-[#AAA7A3]">
                    {done}/{totalCount} videos
                  </p>
                </div>
              )
            })}
          </div>

          {/* Video Checklist Rows */}
          <ul className="mt-5 divide-y divide-white/[0.07]">
            {filteredItems.map((item) => {
              const isMine = item.completedBy.includes(currentUserId)
              const safeYtHref = /^[A-Za-z0-9_-]{8,20}$/.test(item.youtubeVideoId) && !item.youtubeVideoId.startsWith('demoVid')
                ? `https://www.youtube.com/watch?v=${item.youtubeVideoId}`
                : null

              return (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center gap-3 py-3 transition-colors hover:bg-white/[0.02]"
                >
                  <button
                    type="button"
                    aria-pressed={isMine}
                    onClick={() => onToggleVideo(activePlaylist.id, item.id)}
                    className={cn(
                      'sf-focus grid size-6 shrink-0 cursor-pointer place-items-center rounded-[7px] border transition-colors',
                      isMine
                        ? 'border-[#FF814D] bg-[#FF814D] text-[#141414]'
                        : 'border-white/25 bg-transparent hover:border-[#FF814D]'
                    )}
                  >
                    {isMine && <Check className="size-3.5" strokeWidth={3} />}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          'truncate text-sm font-medium',
                          isMine ? 'text-[#AAA7A3] line-through' : 'text-[#F5F3EF]'
                        )}
                      >
                        {item.title}
                      </span>
                      {safeYtHref && (
                        <a
                          href={safeYtHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${item.title} on YouTube`}
                          className="shrink-0 text-[#AAA7A3] hover:text-[#FF814D]"
                        >
                          <ExternalLink className="size-3.5" />
                        </a>
                      )}
                    </div>
                    <span className="font-mono text-[11px] text-[#AAA7A3]">
                      {formatDuration(item.durationSec)}
                    </span>
                  </div>

                  {/* Friends who completed this lecture */}
                  <div className="flex items-center -space-x-1.5">
                    {item.completedBy.map((uid) => {
                      const mem = members.find((m) => m.id === uid)
                      if (!mem) return null
                      return (
                        <span
                          key={uid}
                          title={`${mem.displayName} completed`}
                          className="grid size-6 place-items-center rounded-full border-2 border-[#1D1C1B] text-[9px] font-bold text-[#141414]"
                          style={{ backgroundColor: mem.avatarColor }}
                        >
                          {mem.initials}
                        </span>
                      )
                    })}
                    {item.completedBy.length === 0 && (
                      <span className="font-mono text-[10px] text-[#AAA7A3]/60">None yet</span>
                    )}
                  </div>
                </li>
              )
            })}
            {filteredItems.length === 0 && (
              <li className="py-6 text-center text-sm text-[#AAA7A3]">
                No lectures match &ldquo;{searchFilter}&rdquo;.
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  )
}
