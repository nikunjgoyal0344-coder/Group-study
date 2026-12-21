export type ModuleId =
  | 'youtube'
  | 'chat'
  | 'goals'
  | 'compare'
  | 'leetcode'
  | 'pomodoro'
  | 'whiteboard'
  | 'ai'
  | 'streaks'

export type MemberRole = 'owner' | 'admin' | 'member'

export interface CodingStats {
  platform: 'leetcode' | 'codeforces'
  handle: string
  totalSolved: number
  easySolved: number
  mediumSolved: number
  hardSolved: number
  rating: number
  streakDays: number
  fetchedAt: string
  source: 'live' | 'cached' | 'demo'
}

export interface StudyMember {
  id: string
  displayName: string
  initials: string
  avatarColor: string
  role: MemberRole
  streakDays: number
  longestStreak: number
  focusMinutesWeek: number
  completedGoalCount: number
  totalGoalCount: number
  badges: string[]
  isFocusing: boolean
  coding: {
    leetcode?: CodingStats
    codeforces?: CodingStats
  }
}

export interface PlaylistItem {
  id: string
  youtubeVideoId: string
  position: number
  title: string
  durationSec: number
  thumbnailUrl: string
  completedBy: string[] // member IDs
}

export interface StudyPlaylist {
  id: string
  youtubePlaylistId: string
  title: string
  channelTitle: string
  items: PlaylistItem[]
}

export interface ChatMessage {
  id: string
  userId: string
  authorName: string
  authorColor: string
  kind: 'chat' | 'milestone' | 'system'
  content: string
  createdAt: string
}

export interface SharedGoal {
  id: string
  title: string
  targetCount: number
  unit: 'videos' | 'problems' | 'hours' | 'chapters'
  dueDate: string
  progressByUser: Record<string, number>
}

export interface WhiteboardPoint {
  x: number
  y: number
}

export interface WhiteboardStroke {
  id: string
  tool: 'pen' | 'line' | 'rect' | 'circle' | 'arrow' | 'eraser'
  color: string
  size: number
  points: WhiteboardPoint[]
}

export interface StudyRoomData {
  id: string
  name: string
  description: string
  inviteCode: string
  inviteExpiresAt: string
  enabledModules: ModuleId[]
  currentUserId: string
  members: StudyMember[]
  playlists: StudyPlaylist[]
  messages: ChatMessage[]
  goals: SharedGoal[]
}

export function formatDuration(seconds: number): string {
  const hrs = Math.floor(seconds / 3600)
  const mins = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  return `${mins}:${String(secs).padStart(2, '0')}`
}
