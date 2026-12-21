import { z } from 'zod'

/** Safe URL validator for dynamic links — allows relative paths, hash anchors, http:, https: only. */
export function sanitizeHref(raw: string | undefined | null): string {
  if (!raw) return '#'
  const trimmed = raw.trim()
  if (
    trimmed === '#' ||
    (trimmed.startsWith('/') &&
      !trimmed.startsWith('//') &&
      !trimmed.startsWith('/\\') &&
      !/[\r\n\\]/.test(trimmed))
  ) {
    return trimmed
  }
  if (trimmed.startsWith('#')) return trimmed
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString()
    }
  } catch {
    // Invalid URL — fall back to safe anchor
  }
  return '#'
}

/** Validates CSS color literals before binding them to CSS custom properties. */
const CSS_COLOR_RE =
  /^(#[0-9a-fA-F]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(\s*,\s*(0|1|0?\.\d+))?\s*\)|hsla?\(\s*\d{1,3}\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%(\s*,\s*(0|1|0?\.\d+))?\s*\))$/

export function sanitizeCssColor(value: string | undefined, fallback: string): string {
  if (!value) return fallback
  const trimmed = value.trim()
  return CSS_COLOR_RE.test(trimmed) ? trimmed : fallback
}

/**
 * Strict YouTube playlist ID parser (SSRF-safe).
 * Only allows exact YouTube hostnames or bare playlist IDs matching safe characters.
 */
const PLAYLIST_ID_RE = /^[A-Za-z0-9_-]{10,64}$/
const ALLOWED_YT_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
])

export function parseYouTubePlaylistId(input: string): string | null {
  const trimmed = input.trim()
  if (PLAYLIST_ID_RE.test(trimmed)) return trimmed

  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
    if (!ALLOWED_YT_HOSTS.has(parsed.hostname.toLowerCase())) return null
    const listParam = parsed.searchParams.get('list')
    if (listParam && PLAYLIST_ID_RE.test(listParam)) return listParam
  } catch {
    return null
  }
  return null
}

/** Formats ISO-8601 YouTube durations (e.g. PT1H12M30S) into seconds. */
export function parseIsoDurationToSeconds(iso: string): number {
  const m = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/)
  if (!m) return 0
  const hours = Number(m[1] ?? 0)
  const mins = Number(m[2] ?? 0)
  const secs = Number(m[3] ?? 0)
  return hours * 3600 + mins * 60 + secs
}

export const MODULE_IDS = [
  'youtube',
  'chat',
  'goals',
  'compare',
  'leetcode',
  'pomodoro',
  'whiteboard',
  'ai',
  'streaks',
] as const

export const moduleIdSchema = z.enum(MODULE_IDS)

export const codingHandleSchema = z
  .string()
  .trim()
  .min(1, 'Handle is required')
  .max(39, 'Handle is too long')
  .regex(/^[A-Za-z0-9_.-]+$/, 'Handle may only contain letters, numbers, _, ., and -')

export const displayNameSchema = z
  .string()
  .trim()
  .min(2, 'Enter a name (at least 2 characters)')
  .max(50, 'Name must be 50 characters or fewer')
  .refine((v) => !/[\r\n\t\0-\x1F\x7F]/.test(v), 'Name contains invalid characters')

export const roomCreateSchema = z.object({
  displayName: displayNameSchema.optional(),
  name: z.string().trim().min(2, 'Room name must be at least 2 characters').max(64),
  description: z.string().trim().max(240).optional().default(''),
  enabledModules: z.array(moduleIdSchema).min(1).max(MODULE_IDS.length),
  inviteExpiresHours: z.number().int().min(1).max(720).optional().default(168),
})

export const roomJoinSchema = z.object({
  displayName: displayNameSchema.optional(),
  inviteCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z2-9]{6,12}$/, 'Invalid room code format'),
})

export const roomMessageSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(1000, 'Message exceeds 1,000 characters'),
})

export const videoToggleSchema = z.object({
  playlistItemId: z.string().uuid('Invalid video item ID'),
  completed: z.boolean(),
})

export const roomGoalCreateSchema = z.object({
  title: z.string().trim().min(2, 'Goal title must be at least 2 characters').max(120),
  targetCount: z.number().int().min(1).max(500),
  unit: z.enum(['videos', 'problems', 'hours', 'chapters']),
  dueDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
})

export const goalProgressSchema = z.object({
  goalId: z.string().uuid('Invalid goal ID'),
  delta: z.number().int().min(-50).max(50),
})

export const focusUpdateSchema = z.object({
  mode: z.enum(['focus', 'short_break', 'long_break']),
  durationSec: z.number().int().min(60).max(7200),
  remainingSec: z.number().int().min(0).max(7200),
  status: z.enum(['idle', 'running', 'paused']),
  startedAt: z.string().datetime().nullable(),
})

export const authSignupSchema = z.object({
  displayName: displayNameSchema,
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(254),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password is too long'),
})

export const authLoginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(254),
  password: z.string().min(1, 'Enter your password').max(128),
})

export const chatMessageSchema = z.object({
  roomId: z.string().trim().min(1).max(64),
  content: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(1000, 'Message exceeds 1,000 characters'),
})

export const goalCreateSchema = z.object({
  roomId: z.string().trim().min(1).max(64),
  title: z.string().trim().min(2).max(120),
  targetCount: z.number().int().min(1).max(500),
  unit: z.enum(['videos', 'problems', 'hours', 'chapters']),
  dueDate: z.string().trim().max(32),
})

export const playlistImportSchema = z.object({
  urlOrId: z.string().trim().min(5).max(300),
})

export const codingSyncSchema = z.object({
  platform: z.enum(['leetcode', 'codeforces']),
  handle: codingHandleSchema,
})

export const aiPromptSchema = z.object({
  prompt: z.string().trim().min(3, 'Enter at least 3 characters').max(1500, 'Max 1,500 characters'),
  contextTitle: z.string().trim().max(160).optional(),
  mode: z.enum(['explain', 'quiz', 'summary', 'hint']).default('explain'),
})

export const pomodoroActionSchema = z.object({
  action: z.enum(['start', 'pause', 'reset', 'switch']),
  mode: z.enum(['focus', 'short_break', 'long_break']).optional(),
  durationSec: z.number().int().min(60).max(7200).optional(),
})

export const whiteboardStrokeSchema = z.object({
  id: z.string().max(64),
  tool: z.enum(['pen', 'line', 'rect', 'circle', 'arrow', 'eraser']),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  size: z.number().min(1).max(24),
  points: z.array(z.object({ x: z.number().min(0).max(4000), y: z.number().min(0).max(3000) })).max(500),
})

export const whiteboardSceneSchema = z.object({
  strokes: z.array(whiteboardStrokeSchema).max(400),
})
