'use client'

import { useState } from 'react'
import { Check, ExternalLink, ListChecks, Loader2, PlaySquare, Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatDuration } from '@/lib/types'
import type { StudyMember, StudyPlaylist } from '@/lib/types'

interface Props {
  roomId: string
  isHost: boolean
  playlists: StudyPlaylist[]
  members: StudyMember[]
  currentUserId: string
  searchFilter: string
  onToggleVideo: (playlistId: string, itemId: string) => void
  onPlaylistImported: () => void
  onRemovePlaylist: (playlistId: string) => void
}

export function YouTubeChecklistPanel({
  roomId,
  isHost,
  playlists,
  members,
  currentUserId,
  searchFilter,
  onToggleVideo,
  onPlaylistImported,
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
      setUrlInput('')
      setNotice(`Imported ${data.count} videos into your room checklist.`)
      onPlaylistImported()
      if (data.playlistId) setSelectedPlaylistId(data.playlistId)
    } catch {
      setError('Could not import playlist right now. Please try again.')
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
      <div className="sf-card p-5">
        <h3 className="flex items-center gap-2 text-base font-bold text-[#F4F6FB]">
          <PlaySquare className="size-5 text-[#38BDF8]" />
          YouTube Playlist Checklist
        </h3>
        {isHost ? (
          <>
            <p className="mt-0.5 text-xs text-[#9AA4B2]">
              As the room host, paste a YouTube playlist URL or ID. Every friend checks off their own lecture progress individually.
            </p>

            <form onSubmit={handleImport} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
              <input
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                maxLength={300}
                placeholder="https://www.youtube.com/playlist?list=PL..."
                className="sf-focus flex-1 rounded-[12px] border border-white/15 bg-black px-3.5 py-2.5 text-sm text-[#F4F6FB] placeholder:text-[#9AA4B2]/60"
              />
              <button
                type="submit"
                disabled={loading || !urlInput.trim()}
                className="sf-focus inline-flex h-[42px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[12px] bg-[#38BDF8] px-5 text-sm font-bold text-[#08121F] transition-colors hover:bg-[#0EA5E9] disabled:opacity-45"
              >
                {loading ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
                Import playlist
              </button>
            </form>

            {error && (
              <p className="mt-2.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {error}
              </p>
            )}
            {notice && (
              <p className="mt-2.5 rounded-lg border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-3 py-2 text-xs text-[#BAE6FD]">
                {notice}
              </p>
            )}
          </>
        ) : (
          <p className="mt-1 text-xs text-[#9AA4B2]">
            Only the room host can add YouTube playlists. Check off lectures below to update your own progress.
          </p>
        )}
      </div>

      {playlists.length === 0 ? (
        <div className="sf-card flex flex-col items-center justify-center px-6 py-12 text-center">
          <ListChecks className="size-8 text-[#38BDF8]/70" />
          <h4 className="mt-3 text-sm font-bold text-[#F4F6FB]">No playlists yet</h4>
          <p className="mt-1 max-w-sm text-xs text-[#9AA4B2]">
            {isHost
              ? 'Paste your first YouTube playlist link above to track lectures together with your friends.'
              : 'Waiting for the room host to add a YouTube playlist.'}
          </p>
        </div>
      ) : (
        <>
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
                      ? 'border-[#38BDF8] bg-[#38BDF8] text-[#08121F]'
                      : 'border-white/15 bg-[#0A0A0D] text-[#F4F6FB] hover:border-white/30'
                  )}
                >
                  {pl.title} ({pl.items.length})
                </button>
              ))}
            </div>
          )}

          {activePlaylist && (
            <div className="sf-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <ListChecks className="size-4 text-[#38BDF8]" />
                    <h4 className="text-base font-bold text-[#F4F6FB]">{activePlaylist.title}</h4>
                  </div>
                  <p className="mt-1 font-mono text-xs text-[#9AA4B2]">
                    {activePlaylist.channelTitle ? `${activePlaylist.channelTitle} · ` : ''}
                    {myDoneCount}/{totalCount} lectures · {formatDuration(myDoneSec)} /{' '}
                    {formatDuration(totalSec)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <span className="font-mono text-2xl font-bold text-[#38BDF8]">{pct}%</span>
                    <span className="block text-[10px] tracking-wider text-[#9AA4B2] uppercase">
                      Your progress
                    </span>
                  </div>
                  {isHost && (
                    <button
                      type="button"
                      onClick={() => onRemovePlaylist(activePlaylist.id)}
                      aria-label="Remove playlist"
                      className="sf-focus grid size-9 cursor-pointer place-items-center rounded-lg border border-white/10 text-[#9AA4B2] hover:border-red-500/40 hover:text-red-400"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {members.map((mem) => {
                  const done = activePlaylist.items.filter((i) =>
                    i.completedBy.includes(mem.id)
                  ).length
                  const mPct = totalCount > 0 ? Math.round((done / totalCount) * 100) : 0
                  return (
                    <div
                      key={mem.id}
                      className="rounded-[12px] border border-white/8 bg-[#000000] px-3 py-2.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="truncate font-semibold text-[#F4F6FB]">
                          {mem.displayName}
                        </span>
                        <span className="font-mono font-bold text-[#38BDF8]">{mPct}%</span>
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${mPct}%`, backgroundColor: mem.avatarColor }}
                        />
                      </div>
                      <p className="mt-1 font-mono text-[10px] text-[#9AA4B2]">
                        {done}/{totalCount} videos
                      </p>
                    </div>
                  )
                })}
              </div>

              <ul className="mt-5 divide-y divide-white/[0.07]">
                {filteredItems.map((item) => {
                  const isMine = item.completedBy.includes(currentUserId)
                  const safeYtHref = /^[A-Za-z0-9_-]{8,20}$/.test(item.youtubeVideoId)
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
                            ? 'border-[#38BDF8] bg-[#38BDF8] text-[#08121F]'
                            : 'border-white/25 bg-transparent hover:border-[#38BDF8]'
                        )}
                      >
                        {isMine && <Check className="size-3.5" strokeWidth={3} />}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              'truncate text-sm font-medium',
                              isMine ? 'text-[#9AA4B2] line-through' : 'text-[#F4F6FB]'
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
                              className="shrink-0 text-[#9AA4B2] hover:text-[#38BDF8]"
                            >
                              <ExternalLink className="size-3.5" />
                            </a>
                          )}
                        </div>
                        <span className="font-mono text-[11px] text-[#9AA4B2]">
                          {formatDuration(item.durationSec)}
                        </span>
                      </div>

                      <div className="flex items-center -space-x-1.5">
                        {item.completedBy.map((uid) => {
                          const mem = members.find((m) => m.id === uid)
                          if (!mem) return null
                          return (
                            <span
                              key={uid}
                              title={`${mem.displayName} completed`}
                              className="grid size-6 place-items-center rounded-full border-2 border-[#0A0A0D] text-[9px] font-bold text-[#08121F]"
                              style={{ backgroundColor: mem.avatarColor }}
                            >
                              {mem.initials}
                            </span>
                          )
                        })}
                      </div>
                    </li>
                  )
                })}
                {filteredItems.length === 0 && (
                  <li className="py-6 text-center text-sm text-[#9AA4B2]">
                    No lectures match &ldquo;{searchFilter}&rdquo;.
                  </li>
                )}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  )
}
