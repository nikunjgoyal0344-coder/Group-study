'use client'

import {
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import type {
  CSSProperties,
  FocusEvent,
  FormEvent,
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from 'react'
import {
  animate,
  AnimatePresence,
  domMax,
  LazyMotion,
  m,
  MotionConfig,
  useMotionValue,
  useReducedMotion,
} from 'motion/react'
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Check,
  ChevronDown,
  Code2,
  Eye,
  Flame,
  Layers,
  LayoutGrid,
  ListChecks,
  Menu,
  MessageSquare,
  MousePointerClick,
  PenTool,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Target,
  Timer,
  User,
  Users,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { sanitizeCssColor, sanitizeHref } from '@/lib/security/validation'
import type { ModuleId } from '@/lib/types'

export type StudyForgeIconName =
  | 'youtube'
  | 'chat'
  | 'goals'
  | 'compare'
  | 'leetcode'
  | 'pomodoro'
  | 'whiteboard'
  | 'ai'
  | 'streaks'
  | 'layout-grid'
  | 'code'
  | 'layers'
  | 'timer'
  | 'book'
  | 'users'

const ICONS: Record<StudyForgeIconName, LucideIcon> = {
  youtube: ListChecks,
  chat: MessageSquare,
  goals: Target,
  compare: BarChart3,
  leetcode: Code2,
  pomodoro: Timer,
  whiteboard: PenTool,
  ai: Sparkles,
  streaks: Flame,
  'layout-grid': LayoutGrid,
  code: Code2,
  layers: Layers,
  timer: Timer,
  book: BookOpen,
  users: Users,
}

const resolveIcon = (icon: StudyForgeIconName | LucideIcon): LucideIcon =>
  typeof icon === 'string' ? ICONS[icon] : icon

export interface StudyForgeCategory {
  label: string
  icon: StudyForgeIconName | LucideIcon
  href: string
  blurb: string
}

export interface StudyForgeModuleTile {
  id: ModuleId
  name: string
  category: string
  stat: string
  description: string
  icon: StudyForgeIconName | LucideIcon
}

export interface StudyForgePreset {
  id: string
  label: string
  icon: StudyForgeIconName | LucideIcon
  modules: ModuleId[]
  title: [string, string, string]
}

export interface StudyForgeTheme {
  page: string
  card: string
  ink: string
  grey: string
  accent: string
  accentDeep: string
  onAccent: string
  line: string
}

export interface StudyForgeProps {
  brand?: { name: string; href: string }
  categories?: Record<string, StudyForgeCategory>
  categoryOrder?: string[]
  modules: StudyForgeModuleTile[]
  presets: StudyForgePreset[]
  defaultPreset?: string
  theme?: Partial<StudyForgeTheme>
  splashEnabled?: boolean
  focusActive?: boolean
  accountLabel?: string | null
  accountSignedIn?: boolean
  onCreateRoom?: (selectedModules: ModuleId[]) => void
  onOpenJoinModal?: () => void
  onOpenAuthModal?: () => void
  onSearchQuery?: (query: string) => void
  reducedMotion?: boolean
  className?: string
}

const EASE_OUT = [0.22, 1, 0.36, 1] as const

const DEFAULT_THEME: StudyForgeTheme = {
  page: '#000000',
  card: '#0A0A0D',
  ink: '#F4F6FB',
  grey: '#9AA4B2',
  accent: '#38BDF8',
  accentDeep: '#0EA5E9',
  onAccent: '#08121F',
  line: 'rgba(255, 255, 255, 0.14)',
}

const DEFAULT_SHADER = {
  base: [0.0, 0.0, 0.0] as [number, number, number],
  light: [0.42, 0.72, 1.0] as [number, number, number],
  intensity: 0.18,
  dust: 0.45,
  grain: 0.02,
  cursor: 0.35,
  speed: 1,
  resolution: 0.75,
}

const SPLASH_DEFAULTS = {
  skipBelow: 1024,
  firstStrike: 0.22,
  strikeEvery: 0.08,
  hold: 0.38,
  flight: 0.72,
  sparks: 7,
  storageKey: 'studyforge-splash-seen',
}

interface ContextValue {
  brand: { name: string; href: string }
  categories: Record<string, Omit<StudyForgeCategory, 'icon'> & { icon: LucideIcon }>
  categoryOrder: string[]
  modules: Array<Omit<StudyForgeModuleTile, 'icon'> & { icon: LucideIcon }>
  presets: Array<Omit<StudyForgePreset, 'icon'> & { icon: LucideIcon }>
  defaultPreset: string
  splashEnabled: boolean
  focusActive: boolean
  accountLabel: string | null
  accountSignedIn: boolean
  onCreateRoom?: (selectedModules: ModuleId[]) => void
  onOpenJoinModal?: () => void
  onOpenAuthModal?: () => void
  onSearchQuery?: (query: string) => void
  reducedProp: boolean | undefined
}

const StudyForgeCtx = createContext<ContextValue | null>(null)
const useStudyForge = () => {
  const v = useContext(StudyForgeCtx)
  if (!v) throw new Error('StudyForge parts must render inside <StudyForgeHero>')
  return v
}

const useMediaQuery = (query: string) => {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    [query]
  )
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false
  )
}

const useReducedPref = () => {
  const { reducedProp } = useStudyForge()
  const system = useMediaQuery('(prefers-reduced-motion: reduce)')
  return reducedProp ?? system
}

const OpeningCtx = createContext<{ opened: boolean; open: () => void }>({
  opened: true,
  open: () => {},
})

/* ---------------------- WebGL2 Window Light Backdrop ---------------------- */

const VERTEX_SHADER = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`

const FRAGMENT_SHADER = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uMouse;
uniform vec3 uBase;
uniform vec3 uLight;
uniform float uIntensity;
uniform float uDust;
uniform float uGrain;
uniform float uCursor;
uniform float uReveal;
out vec4 fragColor;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}
void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 uv = frag / uRes;
  float unit = min(uRes.x, uRes.y);
  vec2 p = frag / unit;
  vec2 size = uRes / unit;
  vec2 mouse = uMouse * size;
  float t = uTime;

  float sway = sin(t * 0.07) * 0.035 + (uMouse.x - 0.5) * 0.08 * uCursor;
  vec2 dir = normalize(vec2(0.62 + sway, -1.0));
  vec2 origin = vec2(size.x * 0.08, size.y + 0.32);
  vec2 d = p - origin;
  float along = dot(d, dir);
  float across = dot(d, vec2(-dir.y, dir.x));
  float width = 0.2 + along * 0.24;
  float open = smoothstep(0.0, 1.0, uReveal);
  float reach = width * mix(0.04, 1.0, open);
  float shape = smoothstep(reach, reach * 0.3, abs(across)) * smoothstep(0.0, 0.35, along) * exp(-along * 0.5) * open;

  float a = across / width;
  shape *= 1.0 - 0.5 * smoothstep(0.07, 0.0, abs(a));
  shape *= 1.0 - 0.35 * smoothstep(0.05, 0.0, abs(along - 0.85));

  float beam = 0.0;
  float dust = 0.0;
  if (shape > 0.001) {
    float haze = fbm(p * vec2(2.2, 3.0) + vec2(t * 0.03, -t * 0.045));
    float shafts = noise(vec2(across * 13.0, t * 0.12));
    beam = shape * (0.5 + 0.9 * haze) * (0.72 + 0.5 * shafts);
    for (int l = 0; l < 2; l++) {
      float fl = float(l);
      float scale = 22.0 + fl * 16.0;
      vec2 q = p * scale;
      q.y -= t * (0.35 + fl * 0.2);
      q.x += sin(t * 0.25 + fl * 2.0 + q.y * 0.08) * 0.6;
      vec2 id = floor(q);
      vec2 f = fract(q) - 0.5;
      float h = hash(id + fl * 13.1);
      vec2 offset = vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5;
      float r = length(f - offset * 0.7);
      float twinkle = 0.55 + 0.45 * sin(t * (0.8 + h * 2.0) + h * 30.0);
      dust += step(0.86, h) * smoothstep(mix(0.05, 0.12, h), 0.0, r) * twinkle * (1.0 - fl * 0.35);
    }
    dust *= smoothstep(0.02, 0.35, shape);
  }
  vec2 m = p - mouse;
  float glow = exp(-dot(m, m) * 7.0) * uCursor;
  vec3 col = uBase + uLight * (beam * uIntensity + dust * uDust * 0.5 + glow * 0.05);
  col *= mix(0.76, 1.0, smoothstep(1.25, 0.35, length((uv - 0.5) * vec2(1.2, 1.0))));
  col += (hash(frag + fract(t * 7.3) * 91.0) - 0.5) * uGrain;
  fragColor = vec4(col, 1.0);
}`

const compileShader = (gl: WebGL2RenderingContext, type: number, source: string) => {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

const WorkshopLight = ({
  reduceMotion,
  finePointer,
  lit,
}: {
  reduceMotion: boolean
  finePointer: boolean
  lit: boolean
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const flagsRef = useRef({ reduceMotion, finePointer, lit })
  const syncRef = useRef<() => void>(() => {})

  useEffect(() => {
    flagsRef.current = { reduceMotion, finePointer, lit }
    syncRef.current()
  }, [reduceMotion, finePointer, lit])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let teardown = () => {}

    const setup = () => {
      const gl = canvas.getContext('webgl2', {
        antialias: false,
        alpha: false,
        powerPreference: 'low-power',
      })
      if (!gl) return () => {}
      const vertex = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER)
      const fragment = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER)
      const program = gl.createProgram()
      const vao = gl.createVertexArray()
      if (!vertex || !fragment || !program) return () => {}

      gl.attachShader(program, vertex)
      gl.attachShader(program, fragment)
      gl.linkProgram(program)
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return () => {}

      gl.useProgram(program)
      gl.bindVertexArray(vao)

      const at = (n: string) => gl.getUniformLocation(program, n)
      const uRes = at('uRes')
      const uTime = at('uTime')
      const uMouse = at('uMouse')
      const uReveal = at('uReveal')
      const uCursor = at('uCursor')

      gl.uniform3fv(at('uBase'), DEFAULT_SHADER.base)
      gl.uniform3fv(at('uLight'), DEFAULT_SHADER.light)
      gl.uniform1f(at('uIntensity'), DEFAULT_SHADER.intensity)
      gl.uniform1f(at('uDust'), DEFAULT_SHADER.dust)
      gl.uniform1f(at('uGrain'), DEFAULT_SHADER.grain)

      const target = { x: 0.3, y: 0.7 }
      const mouse = { ...target }
      const rect = { left: 0, top: 0, width: 1, height: 1 }
      let frame = 0
      let visible = true
      let last = performance.now()
      let time = 0
      let openedAt: number | null = null
      let stale = false

      const resize = () => {
        const scale = Math.min(window.devicePixelRatio, 1.5) * DEFAULT_SHADER.resolution
        const w = Math.max(1, Math.round(canvas.clientWidth * scale))
        const h = Math.max(1, Math.round(canvas.clientHeight * scale))
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w
          canvas.height = h
          gl.viewport(0, 0, w, h)
        }
        gl.uniform2f(uRes, w, h)
      }
      const measure = () => {
        const box = canvas.getBoundingClientRect()
        stale = false
        rect.left = box.left
        rect.top = box.top
        rect.width = box.width || 1
        rect.height = box.height || 1
      }
      const draw = (now: number) => {
        const { reduceMotion: still, finePointer: fine, lit: isLit } = flagsRef.current
        time += Math.min(now - last, 50) * 0.001 * DEFAULT_SHADER.speed
        last = now
        mouse.x += (target.x - mouse.x) * 0.04
        mouse.y += (target.y - mouse.y) * 0.04
        if (isLit && openedAt === null) openedAt = time
        const opening = openedAt === null ? 0 : (time - openedAt) / 1.5
        gl.uniform1f(uTime, still ? 12 : time)
        gl.uniform1f(uReveal, still ? 1 : Math.min(1, opening))
        gl.uniform1f(uCursor, fine && !still ? DEFAULT_SHADER.cursor : 0)
        gl.uniform2f(uMouse, mouse.x, mouse.y)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      }
      const loop = (now: number) => {
        draw(now)
        frame = requestAnimationFrame(loop)
      }
      const stop = () => {
        cancelAnimationFrame(frame)
        frame = 0
      }
      const sync = () => {
        const { reduceMotion: still, lit: isLit } = flagsRef.current
        const run = isLit && !still && visible && !document.hidden
        if (run && !frame) {
          last = performance.now()
          frame = requestAnimationFrame(loop)
        } else if (!run && frame) {
          stop()
        }
        if (!run) draw(performance.now())
      }
      const onPointer = (e: PointerEvent) => {
        if (!flagsRef.current.finePointer || flagsRef.current.reduceMotion) return
        if (stale) measure()
        target.x = (e.clientX - rect.left) / rect.width
        target.y = 1 - (e.clientY - rect.top) / rect.height
      }
      const markStale = () => {
        stale = true
      }

      const ro = new ResizeObserver(() => {
        resize()
        measure()
        if (!frame) draw(performance.now())
      })
      const io = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting
        sync()
      })

      resize()
      measure()
      draw(performance.now())
      canvas.dataset.ready = 'true'
      syncRef.current = sync
      sync()

      ro.observe(canvas)
      io.observe(canvas)
      document.addEventListener('visibilitychange', sync)
      window.addEventListener('scroll', markStale, { passive: true })
      window.addEventListener('pointermove', onPointer, { passive: true })

      return () => {
        stop()
        syncRef.current = () => {}
        ro.disconnect()
        io.disconnect()
        document.removeEventListener('visibilitychange', sync)
        window.removeEventListener('scroll', markStale)
        window.removeEventListener('pointermove', onPointer)
        gl.deleteVertexArray(vao)
        gl.deleteProgram(program)
        gl.deleteShader(vertex)
        gl.deleteShader(fragment)
      }
    }

    const onLost = (e: Event) => {
      e.preventDefault()
      teardown()
      teardown = () => {}
    }
    const onRestored = () => {
      teardown = setup()
    }
    teardown = setup()
    canvas.addEventListener('webglcontextlost', onLost)
    canvas.addEventListener('webglcontextrestored', onRestored)
    return () => {
      teardown()
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
    }
  }, [])

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="sf-light-fallback absolute inset-0" />
      <canvas ref={canvasRef} className="sf-light-canvas absolute inset-0 size-full" />
    </div>
  )
}

/* ------------------------ Splash Wordmark Animation ------------------------ */

const STRIKE = 0.34
const DOT_DROP = 0.4
const COOLING = ['#E0F2FE', '#7DD3FC', '#38BDF8', '#F4F6FB']
const GLOW = [
  '0 0 28px rgba(125,211,252,0.9)',
  '0 0 18px rgba(56,189,248,0.55)',
  '0 0 8px rgba(56,189,248,0.2)',
  '0 0 0 rgba(56,189,248,0)',
]

const rand = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

const sparksFor = (seed: number, count: number) =>
  Array.from({ length: count }, (_, i) => {
    const angle = -Math.PI * (0.1 + 0.8 * rand(seed * 31 + i))
    const speed = 42 + 78 * rand(seed * 17 + i * 3)
    const r = (v: number) => Math.round(v * 10) / 10
    return {
      x: r(Math.cos(angle) * speed),
      y: r(Math.sin(angle) * speed),
      fall: r(26 + 44 * rand(seed * 7 + i * 11)),
      size: r(2 + 2.2 * rand(seed * 5 + i)),
      duration: r(0.48 + 0.28 * rand(seed * 13 + i * 5)),
    }
  })

const Spark = ({
  spark,
  at,
  go,
}: {
  spark: ReturnType<typeof sparksFor>[number]
  at: number
  go: boolean
}) => {
  const ref = useRef<HTMLSpanElement>(null)
  const animRef = useRef<Animation | null>(null)
  useEffect(() => {
    const node = ref.current
    if (!go || !node || animRef.current) return
    animRef.current = node.animate(
      [
        { opacity: 0, transform: 'translate(0px, 0px)', offset: 0, easing: 'ease-out' },
        { opacity: 1, transform: 'translate(0px, 0px)', offset: 0.02, easing: 'ease-out' },
        { opacity: 1, transform: `translate(${spark.x * 0.6}px, ${spark.y * 0.6}px)`, offset: 0.4, easing: 'ease-out' },
        { opacity: 0, transform: `translate(${spark.x}px, ${spark.y + spark.fall}px)`, offset: 1 },
      ],
      { duration: spark.duration * 1000, delay: at * 1000, fill: 'both' }
    )
  }, [go, spark, at])
  useEffect(() => () => animRef.current?.cancel(), [])
  return (
    <span
      ref={ref}
      style={{ opacity: 0, width: spark.size, height: spark.size }}
      className="sf-spark absolute rounded-full"
    />
  )
}

const ForgeSplash = () => {
  const { brand } = useStudyForge()
  const { open: openHero } = useContext(OpeningCtx)
  const reduceMotion = useReducedPref()
  const [stage, setStage] = useState<'dark' | 'forge' | 'handoff' | 'skip' | 'done'>('dark')
  const rootRef = useRef<HTMLDivElement>(null)
  const wordRef = useRef<HTMLDivElement>(null)
  const shakeX = useMotionValue(0)
  const openedRef = useRef(false)
  const skipRef = useRef<() => void>(() => {})

  const letters = useMemo(() => brand.name.split(''), [brand.name])
  const strikeAt = (i: number) => SPLASH_DEFAULTS.firstStrike + i * SPLASH_DEFAULTS.strikeEvery
  const dotAt = strikeAt(letters.length) + 0.06
  const dotImpact = dotAt + DOT_DROP
  const handoffAt = dotImpact + SPLASH_DEFAULTS.hold
  const go = stage === 'forge' || stage === 'handoff'

  useEffect(() => {
    const root = rootRef.current?.closest<HTMLElement>('.sf-forge-root')
    const timers: number[] = []
    const later = (sec: number, fn: () => void) => timers.push(window.setTimeout(fn, sec * 1000))
    if (openedRef.current) return
    let cancelled = false

    const open = () => {
      if (openedRef.current) return
      openedRef.current = true
      openHero()
    }
    const finish = () => {
      root?.removeAttribute('data-splash')
      setStage('done')
    }

    let seen = false
    try {
      seen = sessionStorage.getItem(SPLASH_DEFAULTS.storageKey) === '1'
    } catch {
      seen = false
    }
    const small = window.matchMedia(`(max-width: ${SPLASH_DEFAULTS.skipBelow - 0.02}px)`).matches
    if (reduceMotion || seen || small) {
      later(0, () => {
        open()
        finish()
      })
      return () => timers.forEach((t) => window.clearTimeout(t))
    }

    root?.setAttribute('data-splash', 'on')
    let handed = false
    const handoff = () => {
      if (handed) return
      handed = true
      const word = wordRef.current
      const logo = root?.querySelector<HTMLElement>('.sf-nav-logo')
      setStage('handoff')
      open()
      try {
        sessionStorage.setItem(SPLASH_DEFAULTS.storageKey, '1')
      } catch {
        // Ignore storage errors
      }
      if (!word || !logo) {
        later(0.35, finish)
        return
      }
      const from = word.getBoundingClientRect()
      const to = logo.getBoundingClientRect()
      animate(
        word,
        { x: [0, to.left - from.left], y: [0, to.top - from.top], scale: [1, to.height / from.height] },
        { duration: SPLASH_DEFAULTS.flight, ease: [0.7, 0, 0.2, 1] }
      ).then(finish)
    }

    const jolt = (s: number) => animate(shakeX, [0, -s, s * 0.6, 0], { duration: 0.14 })
    let started = false
    const start = () => {
      if (started) return
      started = true
      setStage('forge')
      letters.forEach((_, idx) =>
        later(SPLASH_DEFAULTS.firstStrike + idx * SPLASH_DEFAULTS.strikeEvery + STRIKE * 0.35, () =>
          jolt(1.4)
        )
      )
      later(dotImpact, () => jolt(2.6))
      later(handoffAt, handoff)
    }

    document.fonts.ready.then(() => !cancelled && start())
    later(0.55, start)

    const onSkip = () => {
      if (handed) return
      handed = true
      started = true
      timers.forEach((t) => window.clearTimeout(t))
      timers.length = 0
      setStage('skip')
      open()
      later(0.28, finish)
    }
    skipRef.current = onSkip
    window.addEventListener('keydown', onSkip, { once: true })
    return () => {
      cancelled = true
      timers.forEach((t) => window.clearTimeout(t))
      window.removeEventListener('keydown', onSkip)
      root?.removeAttribute('data-splash')
    }
  }, [reduceMotion, openHero, shakeX, letters, dotImpact, handoffAt])

  if (stage === 'done') return null

  return (
    <div
      ref={rootRef}
      aria-hidden
      onPointerDown={() => skipRef.current()}
      className="sf-splash fixed inset-0 z-[100] grid cursor-pointer place-items-center"
    >
      <m.div
        initial={{ opacity: 1 }}
        animate={{ opacity: stage === 'handoff' || stage === 'skip' ? 0 : 1 }}
        transition={{ duration: stage === 'skip' ? 0.25 : SPLASH_DEFAULTS.flight * 0.85 }}
        className="absolute inset-0 bg-[var(--fg-page)]"
      />
      <m.div
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: stage === 'forge' ? 1 : 0, scale: stage === 'forge' ? 1 : 1.2 }}
        transition={{ duration: 0.55 }}
        className="sf-splash-heat absolute size-[65vmin] rounded-full"
      />
      <m.div
        style={{ x: shakeX }}
        animate={{ opacity: stage === 'skip' ? 0 : 1 }}
        className="relative flex flex-col items-center"
      >
        <div
          ref={wordRef}
          className="sf-nav-logo sf-splash-word relative flex origin-top-left leading-none font-extrabold tracking-[-0.045em] text-[var(--fg-ink)]"
        >
          <m.span
            initial={{ opacity: 0, scaleX: 0.4 }}
            animate={{ opacity: stage === 'forge' ? 1 : 0, scaleX: 1 }}
            transition={{ duration: 0.45 }}
            className="absolute inset-x-[-6%] bottom-[0.02em] h-px bg-white/15"
          />
          {letters.map((letter, idx) => (
            <span key={`${letter}-${idx}`} className="relative inline-block">
              <m.span
                initial={{ opacity: 0 }}
                animate={
                  go
                    ? {
                        opacity: 1,
                        y: ['-0.32em', '0em', '0em'],
                        scaleY: [1.1, 0.84, 1],
                        scaleX: [0.94, 1.12, 1],
                        color: COOLING,
                        textShadow: GLOW,
                      }
                    : { opacity: 0 }
                }
                transition={{
                  opacity: { duration: 0.05, delay: strikeAt(idx) },
                  y: { duration: STRIKE, delay: strikeAt(idx), times: [0, 0.35, 1] },
                  scaleY: { duration: STRIKE, delay: strikeAt(idx), times: [0, 0.35, 1] },
                  scaleX: { duration: STRIKE, delay: strikeAt(idx), times: [0, 0.35, 1] },
                  color: { duration: 1.0, delay: strikeAt(idx) + 0.08, times: [0, 0.2, 0.55, 1] },
                  textShadow: { duration: 1.0, delay: strikeAt(idx) + 0.08, times: [0, 0.2, 0.55, 1] },
                }}
                className="inline-block origin-bottom"
              >
                {letter}
              </m.span>
              <span aria-hidden className="pointer-events-none absolute bottom-[0.1em] left-1/2 size-0">
                {sparksFor(idx + 1, SPLASH_DEFAULTS.sparks).map((sp, sIdx) => (
                  <Spark
                    key={sIdx}
                    spark={sp}
                    at={SPLASH_DEFAULTS.firstStrike + idx * SPLASH_DEFAULTS.strikeEvery + STRIKE * 0.35}
                    go={go}
                  />
                ))}
              </span>
            </span>
          ))}
          <span className="relative inline-block">
            <m.span
              initial={{ opacity: 0 }}
              animate={go ? { opacity: 1, y: ['-1.5em', '0em', '-0.06em', '0em'] } : { opacity: 0 }}
              transition={{
                opacity: { duration: 0.05, delay: dotAt },
                y: { duration: DOT_DROP + 0.18, delay: dotAt, times: [0, 0.7, 0.85, 1], ease: 'easeIn' },
              }}
              className="sf-ember inline-block text-[var(--fg-accent)]"
            >
              .
            </m.span>
            <span aria-hidden className="pointer-events-none absolute bottom-[0.1em] left-1/2 size-0">
              {sparksFor(99, SPLASH_DEFAULTS.sparks * 2).map((sp, sIdx) => (
                <Spark key={sIdx} spark={sp} at={dotImpact} go={go} />
              ))}
            </span>
          </span>
        </div>
        <m.p
          initial={{ opacity: 0, letterSpacing: '0.42em' }}
          animate={{
            opacity: stage === 'forge' ? 1 : 0,
            letterSpacing: stage === 'forge' ? '0.28em' : '0.42em',
          }}
          transition={{ duration: 0.55, delay: stage === 'forge' ? Math.max(0, dotImpact - 0.1) : 0 }}
          className="absolute top-[calc(100%+24px)] font-mono text-[11px] whitespace-nowrap text-[var(--fg-grey)] uppercase"
        >
          Study Together, Stay Ahead
        </m.p>
      </m.div>
    </div>
  )
}

/* ------------------------------- Navbar ------------------------------- */

const Navbar = () => {
  const {
    brand,
    categories,
    categoryOrder,
    focusActive,
    accountLabel,
    accountSignedIn,
    onCreateRoom,
    onOpenJoinModal,
    onOpenAuthModal,
    onSearchQuery,
    modules,
  } = useStudyForge()
  const [scrolled, setScrolled] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [catsOpen, setCatsOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const catsRef = useRef<HTMLLIElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const reduceMotion = useReducedMotion()

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus()
  }, [searchOpen])

  useEffect(() => {
    if (!catsOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCatsOpen(false)
    }
    const onDown = (e: PointerEvent) => {
      if (!catsRef.current?.contains(e.target as Node)) setCatsOpen(false)
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [catsOpen])

  const handleSearch = (e: FormEvent) => {
    e.preventDefault()
    if (!searchOpen) {
      setSearchOpen(true)
      return
    }
    onSearchQuery?.(query.trim().slice(0, 80))
    document.getElementById('workspace')?.scrollIntoView({ behavior: 'smooth' })
  }

  const handleBlurCats = (e: FocusEvent<HTMLLIElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setCatsOpen(false)
  }

  const handleToggleCats = (e: ReactMouseEvent) => {
    if (e.detail > 0 && window.matchMedia('(hover: hover)').matches) setCatsOpen(true)
    else setCatsOpen((v) => !v)
  }

  return (
    <header
      data-scrolled={scrolled || menuOpen}
      className={cn(
        'sticky top-0 z-40 border-b transition-colors duration-300',
        scrolled || menuOpen
          ? 'border-white/10 bg-[#000000]/85 backdrop-blur-md'
          : 'border-transparent bg-transparent'
      )}
    >
      <nav aria-label="Main" className="mx-auto flex h-[72px] w-full max-w-[1600px] items-center gap-4 px-5 sm:px-8 lg:px-14">
        <a
          href={sanitizeHref(brand.href)}
          className="sf-nav-logo sf-focus relative rounded-md text-[23px] leading-none font-extrabold tracking-[-0.045em] text-[var(--fg-ink)]"
        >
          {brand.name}
          <span className="sf-ember inline-block text-[var(--fg-accent)]">.</span>
        </a>

        <ul className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-7 lg:flex">
          <li ref={catsRef} className="relative" onBlur={handleBlurCats}>
            <button
              type="button"
              aria-expanded={catsOpen}
              onClick={handleToggleCats}
              className="sf-focus flex cursor-pointer items-center gap-1 rounded-md py-2 text-[14px] font-medium text-[var(--fg-ink)]/80 transition-colors hover:text-[var(--fg-ink)]"
            >
              Rooms
              <ChevronDown className={cn('size-3.5 transition-transform', catsOpen && 'rotate-180')} />
            </button>
            <AnimatePresence>
              {catsOpen && (
                <m.div
                  initial={{ opacity: 0, y: -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.98 }}
                  transition={{ duration: 0.2, ease: EASE_OUT }}
                  className="absolute top-full left-1/2 z-50 mt-2.5 w-[320px] -translate-x-1/2 rounded-[18px] border border-white/12 bg-[#0A0A0D]/95 p-2 shadow-2xl backdrop-blur-lg"
                >
                  <ul className="grid gap-0.5">
                    {categoryOrder.map((id) => {
                      const cat = categories[id]
                      if (!cat) return null
                      const Icon = cat.icon
                      return (
                        <li key={id}>
                          <a
                            href={sanitizeHref(cat.href)}
                            onClick={() => setCatsOpen(false)}
                            className="sf-focus group flex items-center gap-3 rounded-[12px] p-2 transition-colors hover:bg-white/[0.06]"
                          >
                            <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-white/[0.06] text-[var(--fg-ink)] transition-colors group-hover:bg-[var(--fg-accent)] group-hover:text-[var(--fg-onAccent)]">
                              <Icon className="size-4" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-[13.5px] font-semibold text-[var(--fg-ink)]">
                                {cat.label}
                              </span>
                              <span className="block truncate text-[12px] text-[var(--fg-grey)]">
                                {cat.blurb}
                              </span>
                            </span>
                            <ArrowRight className="size-3.5 text-[var(--fg-grey)] transition-transform group-hover:translate-x-1" />
                          </a>
                        </li>
                      )
                    })}
                  </ul>
                </m.div>
              )}
            </AnimatePresence>
          </li>
          <li>
            <a href="#workspace" className="sf-focus text-[14px] font-medium text-[var(--fg-ink)]/75 hover:text-[var(--fg-ink)]">
              Checklists
            </a>
          </li>
          <li>
            <a href="#workspace" className="sf-focus text-[14px] font-medium text-[var(--fg-ink)]/75 hover:text-[var(--fg-ink)]">
              Compare
            </a>
          </li>
          <li>
            <a href="#workspace" className="sf-focus text-[14px] font-medium text-[var(--fg-ink)]/75 hover:text-[var(--fg-ink)]">
              Whiteboard
            </a>
          </li>
        </ul>

        <div className="ml-auto flex items-center gap-2">
          <form role="search" onSubmit={handleSearch} className="hidden items-center sm:flex">
            <m.div
              initial={false}
              animate={{ width: searchOpen ? 'auto' : 38 }}
              transition={{ duration: reduceMotion ? 0 : 0.28, ease: EASE_OUT }}
              className={cn(
                'flex h-9 items-center overflow-hidden rounded-[10px] border transition-colors',
                searchOpen ? 'border-white/15 bg-[#0A0A0D]' : 'border-transparent'
              )}
            >
              <button
                type="submit"
                aria-label="Search lectures"
                className="sf-focus grid size-9 shrink-0 cursor-pointer place-items-center text-[var(--fg-ink)]/80 hover:text-[var(--fg-ink)]"
              >
                <Search className="size-[17px]" />
              </button>
              <input
                ref={searchInputRef}
                type="search"
                maxLength={80}
                value={query}
                tabIndex={searchOpen ? 0 : -1}
                onChange={(e) => setQuery(e.target.value)}
                onBlur={() => !query && setSearchOpen(false)}
                placeholder="Search lectures..."
                className={cn(
                  'h-full bg-transparent pr-3 text-[13px] text-[var(--fg-ink)] outline-none placeholder:text-[var(--fg-grey)]/75',
                  searchOpen ? 'w-[160px]' : 'w-0'
                )}
              />
            </m.div>
          </form>

          <a
            href="#workspace"
            aria-label="Focus Timer"
            className="sf-focus relative hidden size-9 place-items-center rounded-[10px] text-[var(--fg-ink)]/80 transition-colors hover:bg-white/[0.06] hover:text-[var(--fg-ink)] sm:grid"
          >
            <Timer className="size-[18px]" />
            {focusActive && (
              <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-[var(--fg-accent)] animate-pulse" />
            )}
          </a>

          <button
            type="button"
            onClick={onOpenJoinModal}
            className="sf-focus hidden cursor-pointer rounded-[10px] border border-white/15 px-3 py-1.5 text-[12.5px] font-semibold text-[var(--fg-ink)] transition-colors hover:bg-white/[0.08] md:inline-flex"
          >
            Join Room
          </button>

          <button
            type="button"
            onClick={() => onCreateRoom?.(modules.map((mod) => mod.id))}
            className="sf-focus hidden cursor-pointer items-center gap-1.5 rounded-[10px] bg-[var(--fg-accent)] px-3.5 py-1.5 text-[12.5px] font-bold text-[var(--fg-onAccent)] transition-colors hover:bg-[var(--fg-accentDeep)] sm:inline-flex"
          >
            <Plus className="size-3.5" strokeWidth={2.5} />
            Create Room
          </button>

          <button
            type="button"
            onClick={onOpenAuthModal}
            className="sf-focus hidden cursor-pointer items-center gap-1.5 rounded-[10px] border border-white/15 px-3 py-1.5 text-[12.5px] font-semibold text-[var(--fg-ink)] transition-colors hover:bg-white/[0.08] sm:inline-flex"
          >
            <User className="size-3.5 text-[var(--fg-accent)]" />
            <span className="max-w-[96px] truncate">
              {accountSignedIn && accountLabel ? accountLabel : 'Sign In'}
            </span>
            {accountSignedIn && (
              <span aria-hidden className="size-1.5 rounded-full bg-emerald-400" />
            )}
          </button>

          <button
            type="button"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMenuOpen((v) => !v)}
            className="sf-focus grid size-9 cursor-pointer place-items-center rounded-[10px] border border-white/15 text-[var(--fg-ink)] lg:hidden"
          >
            {menuOpen ? <X className="size-4" /> : <Menu className="size-4" />}
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {menuOpen && (
          <m.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: EASE_OUT }}
            className="overflow-hidden border-t border-white/10 bg-[#000000] lg:hidden"
          >
            <div className="flex flex-col gap-2 px-5 py-4">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  onCreateRoom?.(modules.map((mod) => mod.id))
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-[#38BDF8] px-3 py-2.5 text-left text-sm font-bold text-[#08121F]"
              >
                <Plus className="size-4" />
                Create Room
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  onOpenJoinModal?.()
                }}
                className="rounded-lg px-3 py-2 text-left text-sm font-medium text-[#F4F6FB] hover:bg-white/5"
              >
                Join with Room Code or Link
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  onOpenAuthModal?.()
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-white/12 px-3 py-2 text-left text-sm font-medium text-[#38BDF8] hover:bg-white/5"
              >
                <User className="size-4" />
                {accountSignedIn && accountLabel
                  ? `${accountLabel} (Saved)`
                  : 'Sign In (Optional — Save Progress)'}
              </button>
              <a
                href="#workspace"
                onClick={() => setMenuOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-[#9AA4B2] hover:bg-white/5"
              >
                Open Workspace
              </a>
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </header>
  )
}

/* ----------------------------- Rolling Copy ----------------------------- */

const RollingLine = ({ text, delay }: { text: string; delay: number }) => (
  <AnimatePresence mode="wait" initial={false}>
    <m.span key={text} className="inline-block whitespace-nowrap">
      {text.split('').map((char, index) => (
        <m.span
          key={`${char}-${index}`}
          initial={{ y: '110%' }}
          animate={{ y: '0%', transition: { delay: delay + index * 0.025, duration: 0.45, ease: EASE_OUT } }}
          exit={{ y: '-110%', transition: { delay: index * 0.015, duration: 0.22, ease: [0.55, 0, 1, 0.45] } }}
          className="inline-block"
        >
          {char === ' ' ? '\u00A0' : <span className="sf-letter">{char}</span>}
        </m.span>
      ))}
    </m.span>
  </AnimatePresence>
)

const HeroCopy = memo(function HeroCopy({
  lines,
  go,
  onPrimary,
  onSecondary,
}: {
  lines: string[]
  go: boolean
  onPrimary: () => void
  onSecondary: () => void
}) {
  return (
    <div className="relative max-w-[560px]">
      <m.p
        initial={{ opacity: 0, y: 12 }}
        animate={go ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
        transition={{ delay: 0.08, duration: 0.5, ease: EASE_OUT }}
        className="flex items-center gap-3 font-mono text-[11px] tracking-[0.22em] text-[var(--fg-grey)] uppercase"
      >
        <span aria-hidden className="h-px w-7 bg-[var(--fg-accent)]" />
        Built for College Study Groups
      </m.p>

      <h1 className="sf-display mt-5 text-[var(--fg-ink)]">
        <span className="sr-only">{lines.join(' ')}</span>
        {lines.map((line, i) => (
          <span key={i} aria-hidden className="sf-mask block">
            <m.span
              initial={{ y: '108%' }}
              animate={{ y: go ? '0%' : '108%' }}
              transition={{ delay: 0.16 + i * 0.1, duration: 0.7, ease: EASE_OUT }}
              className={cn('block', i === lines.length - 1 && 'text-[var(--fg-accent)]')}
            >
              <RollingLine text={line} delay={i * 0.07} />
            </m.span>
          </span>
        ))}
      </h1>

      <m.p
        initial={{ opacity: 0, y: 12 }}
        animate={go ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
        transition={{ delay: 0.55, duration: 0.55, ease: EASE_OUT }}
        className="mt-6 max-w-[30rem] text-[15.5px] leading-[1.6] text-[var(--fg-grey)] sm:text-[16.5px]"
      >
        Create a room, share the invite link with friends, turn YouTube playlists into checklists, compare LeetCode &amp; Codeforces progress side by side, chat live, and study in synced focus sprints.
      </m.p>

      <m.div
        initial={{ opacity: 0, y: 12 }}
        animate={go ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
        transition={{ delay: 0.68, duration: 0.55, ease: EASE_OUT }}
        className="mt-8 flex flex-wrap items-center gap-3"
      >
        <button
          type="button"
          onClick={onPrimary}
          className="sf-focus sf-sheen group relative inline-flex h-[50px] cursor-pointer items-center gap-2.5 overflow-hidden rounded-[14px] bg-[var(--fg-accent)] pr-5 pl-6 text-[14.5px] font-bold text-[var(--fg-onAccent)] transition-[background-color,translate,box-shadow] duration-300 hover:-translate-y-0.5 hover:bg-[var(--fg-accentDeep)] hover:shadow-[0_14px_30px_-14px_rgba(56,189,248,0.6)]"
        >
          <Plus className="relative size-[17px]" strokeWidth={2.6} />
          <span className="relative">Create study room</span>
          <ArrowRight className="relative size-[17px] transition-transform group-hover:translate-x-1" />
        </button>
        <button
          type="button"
          onClick={onSecondary}
          className="sf-focus inline-flex h-[50px] cursor-pointer items-center rounded-[14px] border border-white/30 px-5 text-[14.5px] font-medium text-[var(--fg-ink)] transition-colors hover:border-[var(--fg-ink)] hover:bg-[var(--fg-ink)] hover:text-[var(--fg-page)]"
        >
          Join with invite link
        </button>
      </m.div>
    </div>
  )
})

/* ----------------------- Cutting-Mat Study Workbench ----------------------- */

const RULER_MARKS = Array.from({ length: 11 }, (_, i) => i * 10)

const StudyWorkbench = ({
  selectedModules,
  activePresetId,
  hoveredModule,
  finePointer,
  reduceMotion,
  onToggle,
  onHover,
}: {
  selectedModules: ModuleId[]
  activePresetId: string
  hoveredModule: ModuleId | null
  finePointer: boolean
  reduceMotion: boolean
  onToggle: (id: ModuleId) => void
  onHover: (id: ModuleId | null) => void
}) => {
  const { modules } = useStudyForge()
  const boardRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef(0)
  const lampRef = useRef({ x: 24, y: 14 })

  const moveLamp = (x: number, y: number) => {
    lampRef.current = { x, y }
    if (frameRef.current) return
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = 0
      boardRef.current?.style.setProperty('--lx', String(lampRef.current.x))
      boardRef.current?.style.setProperty('--ly', String(lampRef.current.y))
    })
  }
  useEffect(() => () => cancelAnimationFrame(frameRef.current), [])

  return (
    <div className="sf-mat relative rounded-[22px] p-2 pt-7 pl-7 sm:p-2.5 sm:pt-8 sm:pl-8">
      <div aria-hidden className="sf-ruler-x absolute top-2.5 right-3 left-8 h-4 sm:left-[40px]">
        {RULER_MARKS.map((mark) => (
          <span key={mark} className="absolute -translate-x-1/2" style={{ left: `${mark}%` }}>
            {mark / 10}
          </span>
        ))}
      </div>
      <div aria-hidden className="sf-ruler-y absolute top-8 bottom-3 left-2 w-5 sm:top-[40px]">
        {RULER_MARKS.filter((mVal) => mVal < 100).map((mark) => (
          <span key={mark} className="absolute -translate-y-1/2" style={{ top: `${mark}%` }}>
            {mark / 10}
          </span>
        ))}
      </div>

      <div
        ref={boardRef}
        onPointerMove={(e: ReactPointerEvent<HTMLDivElement>) => {
          if (!finePointer || reduceMotion) return
          const r = e.currentTarget.getBoundingClientRect()
          moveLamp(((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100)
        }}
        onPointerLeave={() => moveLamp(24, 14)}
        style={{ '--lx': 24, '--ly': 14 } as CSSProperties}
        className="sf-board relative isolate overflow-hidden rounded-[14px] p-3.5 sm:p-4"
      >
        <div aria-hidden className="sf-grid-bg pointer-events-none absolute inset-0" />
        <div aria-hidden className="sf-lamp pointer-events-none absolute inset-0" />

        {!reduceMotion && (
          <AnimatePresence initial={false}>
            <m.div
              key={activePresetId}
              aria-hidden
              initial={{ x: '-65%', opacity: 0.75 }}
              animate={{ x: '165%', opacity: 0 }}
              transition={{ duration: 0.95, ease: EASE_OUT }}
              className="sf-sweep pointer-events-none absolute inset-y-0 left-0 z-20 w-1/2"
            />
          </AnimatePresence>
        )}

        <div className="relative z-10 grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3">
          {modules.map((mod, idx) => {
            const Icon = mod.icon
            const inKit = selectedModules.includes(mod.id)
            const isHovered = hoveredModule === mod.id
            return (
              <m.button
                key={mod.id}
                type="button"
                aria-pressed={inKit}
                onClick={() => onToggle(mod.id)}
                onPointerEnter={() => onHover(mod.id)}
                onPointerLeave={() => onHover(null)}
                initial={false}
                animate={{
                  y: inKit && !reduceMotion ? -4 : 0,
                  scale: inKit && !reduceMotion ? 1.02 : 1,
                  opacity: inKit || isHovered || selectedModules.length === 0 ? 1 : 0.42,
                }}
                transition={{
                  type: 'spring',
                  stiffness: 290,
                  damping: 25,
                  delay: inKit && !reduceMotion ? idx * 0.03 : 0,
                }}
                className={cn(
                  'sf-focus group relative flex cursor-pointer flex-col items-start rounded-[14px] border p-3.5 text-left transition-colors',
                  inKit
                    ? 'border-[#38BDF8]/60 bg-[#0C141E] shadow-[0_14px_28px_-12px_rgba(0,0,0,0.85)]'
                    : 'border-white/10 bg-[#070709]/85 hover:border-white/25 hover:bg-[#111116]'
                )}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    className={cn(
                      'grid size-8 shrink-0 place-items-center rounded-[10px] transition-colors',
                      inKit
                        ? 'bg-[var(--fg-accent)] text-[var(--fg-onAccent)]'
                        : 'bg-white/[0.07] text-[var(--fg-ink)]'
                    )}
                  >
                    <Icon className="size-4" strokeWidth={2} />
                  </span>
                  <span
                    className={cn(
                      'grid size-5 place-items-center rounded-full border text-[10px] transition-colors',
                      inKit
                        ? 'border-[var(--fg-accent)] bg-[var(--fg-accent)] text-[var(--fg-onAccent)]'
                        : 'border-white/20 text-[var(--fg-grey)]'
                    )}
                  >
                    {inKit ? <Check className="size-3" strokeWidth={3} /> : <Plus className="size-3" />}
                  </span>
                </div>
                <span className="mt-3 block text-[13.5px] font-bold text-[var(--fg-ink)]">
                  {mod.name}
                </span>
                <span className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-[var(--fg-grey)]">
                  {mod.description}
                </span>
                <span className="mt-2.5 inline-flex items-center gap-1 font-mono text-[10px] tracking-[0.08em] text-[#38BDF8] uppercase">
                  {mod.stat}
                </span>
              </m.button>
            )
          })}
        </div>

        <p className="relative z-10 mt-3 flex items-center gap-1.5 font-mono text-[10px] tracking-[0.14em] text-white/55 uppercase">
          <MousePointerClick className="size-3.5 text-[var(--fg-accent)]" />
          Pick the tools to include in your new room
        </p>
      </div>
    </div>
  )
}

/* ----------------------------- Preset Picker ----------------------------- */

const PresetPicker = ({
  active,
  hoveredModule,
  onPick,
  onPeek,
}: {
  active: string
  hoveredModule: ModuleId | null
  onPick: (id: string) => void
  onPeek: (id: string | null) => void
}) => {
  const { presets } = useStudyForge()
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([])
  const activeIdx = presets.findIndex((p) => p.id === active)

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    const next = (activeIdx + step + presets.length) % presets.length
    onPick(presets[next].id)
    btnRefs.current[next]?.focus()
  }

  return (
    <div className="flex flex-col gap-2 2xl:flex-row 2xl:items-center 2xl:justify-between">
      <p className="shrink-0 font-mono text-[10.5px] tracking-[0.2em] text-[var(--fg-grey)] uppercase">
        Room template
      </p>
      <div
        role="radiogroup"
        aria-label="Room template"
        onKeyDown={onKeyDown}
        onPointerLeave={() => onPeek(null)}
        className="flex gap-1 overflow-x-auto rounded-[14px] border border-white/10 bg-[var(--fg-card)] p-1 [scrollbar-width:none]"
      >
        {presets.map((preset, idx) => {
          const isActive = preset.id === active
          const Icon = preset.icon
          const usesModule = Boolean(hoveredModule) && preset.modules.includes(hoveredModule as ModuleId)
          return (
            <button
              key={preset.id}
              ref={(n) => {
                btnRefs.current[idx] = n
              }}
              type="button"
              role="radio"
              aria-checked={isActive}
              tabIndex={isActive ? 0 : -1}
              onClick={() => onPick(preset.id)}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') onPeek(preset.id === active ? null : preset.id)
              }}
              className={cn(
                'sf-focus relative flex h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] px-3 text-[12.5px] font-semibold whitespace-nowrap transition-colors',
                isActive ? 'text-[var(--fg-onAccent)]' : 'text-[var(--fg-ink)]/70 hover:text-[var(--fg-ink)]'
              )}
            >
              {isActive && (
                <m.span
                  layoutId="sf-preset-pill"
                  transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                  className="absolute inset-0 rounded-[10px] bg-[var(--fg-accent)]"
                />
              )}
              <Icon className="relative size-3.5" strokeWidth={2} />
              <span className="relative">{preset.label}</span>
              {usesModule && (
                <span
                  aria-hidden
                  className={cn(
                    'absolute top-1 right-1 size-1.5 rounded-full',
                    isActive ? 'bg-[var(--fg-onAccent)]' : 'bg-[var(--fg-accent)]'
                  )}
                />
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/* ----------------------------- Hero Section ----------------------------- */

const HeroInner = () => {
  const { presets, modules, defaultPreset, onCreateRoom, onOpenJoinModal } = useStudyForge()
  const { opened } = useContext(OpeningCtx)
  const reduceMotion = useReducedPref()
  const finePointer = useMediaQuery('(hover: hover) and (pointer: fine)')

  const initialPreset = presets.find((p) => p.id === defaultPreset) ?? presets[0]
  const [presetId, setPresetId] = useState(initialPreset.id)
  const [selected, setSelected] = useState<ModuleId[]>(initialPreset.modules)
  const [hovered, setHovered] = useState<ModuleId | null>(null)
  const [peek, setPeek] = useState<string | null>(null)

  const currentPreset = presets.find((p) => p.id === presetId) ?? presets[0]
  const previewPreset = peek ? presets.find((p) => p.id === peek) ?? null : null
  const displayedModules = previewPreset ? previewPreset.modules : selected
  const customised =
    selected.length !== currentPreset.modules.length ||
    selected.some((id) => !currentPreset.modules.includes(id))

  const handlePick = (id: string) => {
    const next = presets.find((p) => p.id === id)
    if (!next) return
    setPresetId(id)
    setSelected(next.modules)
    setPeek(null)
  }

  const handleToggle = useCallback((id: ModuleId) => {
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))
  }, [])

  const launchCreate = () => {
    const targetModules = selected.length > 0 ? selected : modules.map((mod) => mod.id)
    onCreateRoom?.(targetModules)
  }

  const HIGHLIGHTS = [
    { icon: Users, text: 'Invite friends by link' },
    { icon: BarChart3, text: 'Live peer comparison' },
    { icon: Sparkles, text: 'Free for study groups' },
  ]

  return (
    <section aria-label="StudyForge room builder" className="relative isolate">
      <WorkshopLight reduceMotion={reduceMotion} finePointer={finePointer} lit={opened} />
      <div className="mx-auto grid w-full max-w-[1600px] grid-cols-1 gap-8 px-5 pt-6 pb-12 sm:px-8 lg:min-h-[calc(100svh-72px)] lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.35fr)] lg:items-center lg:gap-12 lg:px-14 lg:py-8">
        <div className="flex min-w-0 flex-col">
          <HeroCopy
            lines={currentPreset.title}
            go={opened}
            onPrimary={launchCreate}
            onSecondary={() => onOpenJoinModal?.()}
          />
          <m.ul
            initial={{ opacity: 0, y: 12 }}
            animate={opened ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
            transition={{ delay: 0.78, duration: 0.5 }}
            className="mt-10 hidden flex-wrap items-center gap-x-5 gap-y-2 text-[12.5px] text-[var(--fg-grey)] lg:flex"
          >
            {HIGHLIGHTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-1.5">
                <Icon className="size-[15px] text-[var(--fg-accent)]" />
                {text}
              </li>
            ))}
          </m.ul>
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <PresetPicker active={presetId} hoveredModule={hovered} onPick={handlePick} onPeek={setPeek} />
          <div className="relative">
            <StudyWorkbench
              selectedModules={displayedModules}
              activePresetId={previewPreset?.id ?? presetId}
              hoveredModule={hovered}
              finePointer={finePointer}
              reduceMotion={reduceMotion}
              onToggle={handleToggle}
              onHover={setHovered}
            />
            <AnimatePresence>
              {previewPreset && (
                <m.p
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className="pointer-events-none absolute top-11 right-6 z-30 flex items-center gap-1.5 rounded-full bg-[#F4F6FB] px-3 py-1 font-mono text-[10px] font-semibold tracking-[0.12em] text-[#08121F] uppercase"
                >
                  <Eye className="size-3.5" />
                  Preview · {previewPreset.label}
                </m.p>
              )}
            </AnimatePresence>
          </div>

          <div className="flex flex-col gap-3 rounded-[18px] border border-white/10 bg-[var(--fg-card)] p-3 sm:flex-row sm:items-center sm:gap-4 sm:pl-5">
            <div className="shrink-0">
              <p className="font-mono text-[10px] tracking-[0.18em] text-[var(--fg-accent)] uppercase">
                Room Setup
              </p>
              <p className="mt-0.5 text-[14.5px] font-semibold text-[var(--fg-ink)]">
                <span className="tabular-nums">{selected.length}</span>{' '}
                {selected.length === 1 ? 'module' : 'modules'} ·{' '}
                <span className="font-normal text-[var(--fg-grey)]">
                  {customised ? 'Custom' : currentPreset.label}
                </span>
              </p>
            </div>
            <ul className="flex min-h-9 min-w-0 flex-1 items-center gap-1.5 overflow-x-auto [scrollbar-width:none]">
              {selected.map((id) => {
                const mod = modules.find((x) => x.id === id)
                if (!mod) return null
                const Icon = mod.icon
                return (
                  <li key={id} className="shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggle(id)}
                      title={`Remove ${mod.name}`}
                      className="sf-focus group inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] bg-white/[0.06] px-2.5 py-1.5 text-[11.5px] font-medium text-[var(--fg-ink)] transition-colors hover:bg-white/[0.12]"
                    >
                      <Icon className="size-3.5 text-[var(--fg-accent)]" />
                      <span className="max-w-[90px] truncate">{mod.name.split(' ')[0]}</span>
                      <X className="size-3 text-[var(--fg-grey)] group-hover:text-white" />
                    </button>
                  </li>
                )
              })}
              {selected.length === 0 && (
                <li className="text-[12.5px] text-[var(--fg-grey)]">
                  Select modules above to include in your room.
                </li>
              )}
            </ul>
            <div className="flex shrink-0 items-center gap-2">
              {customised && (
                <button
                  type="button"
                  onClick={() => setSelected(currentPreset.modules)}
                  aria-label="Reset template modules"
                  className="sf-focus grid size-10 cursor-pointer place-items-center rounded-[12px] text-[var(--fg-grey)] transition-colors hover:bg-white/[0.06] hover:text-[var(--fg-ink)]"
                >
                  <RotateCcw className="size-4" />
                </button>
              )}
              <button
                type="button"
                onClick={launchCreate}
                className="sf-focus group inline-flex h-10 cursor-pointer items-center gap-2 rounded-[12px] bg-[var(--fg-accent)] px-4 text-[13.5px] font-bold text-[var(--fg-onAccent)] transition-colors hover:bg-[var(--fg-accentDeep)]"
              >
                <Plus className="size-4" strokeWidth={2.5} />
                <span>Create room</span>
              </button>
            </div>
          </div>
        </div>

        <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[12.5px] text-[var(--fg-grey)] lg:hidden">
          {HIGHLIGHTS.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-1.5">
              <Icon className="size-[15px] text-[var(--fg-accent)]" />
              {text}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

const SCOPED_CSS = `
.sf-forge-root .sf-display {
  font-size: clamp(2.5rem, 0.9rem + 6.2vw, 4.2rem);
  font-weight: 760;
  line-height: 0.96;
  letter-spacing: -0.045em;
}
@media (min-width: 1024px) {
  .sf-forge-root .sf-display {
    font-size: clamp(48px, min(5.1vw, 8.6svh), 82px);
  }
}
.sf-mask { overflow: hidden; padding-bottom: 0.08em; margin-bottom: -0.08em; }
.sf-letter {
  display: inline-block;
  transform-origin: 50% 100%;
  transition: translate 0.65s cubic-bezier(0.34, 1.56, 0.64, 1), scale 0.65s cubic-bezier(0.34, 1.56, 0.64, 1), color 0.7s;
}
@media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .sf-letter:hover { translate: 0 0.07em; scale: 1.04 0.9; color: var(--fg-accent); transition: translate 0.07s, scale 0.07s, color 0.07s; }
}
.sf-sheen::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(100deg, transparent 30%, rgba(255,255,255,0.34) 50%, transparent 70%);
  transform: translateX(-120%);
  pointer-events: none;
}
.sf-sheen:hover::after { transform: translateX(120%); transition: transform 0.65s cubic-bezier(0.22, 1, 0.36, 1); }
.sf-light-fallback { background: linear-gradient(148deg, transparent 8%, rgba(56,189,248,0.09) 24%, rgba(56,189,248,0.03) 44%, transparent 62%); }
.sf-light-canvas { opacity: 0; transition: opacity 1.1s ease; }
.sf-light-canvas[data-ready='true'] { opacity: 1; }
.sf-mat { background: var(--fg-card); border: 1px solid rgba(255,255,255,0.08); box-shadow: 0 36px 72px -38px rgba(0,0,0,0.92); }
.sf-board { background: #050507; }
.sf-grid-bg {
  background-image:
    linear-gradient(rgba(148,163,184,0.05) 1px, transparent 1px),
    linear-gradient(90deg, rgba(148,163,184,0.05) 1px, transparent 1px);
  background-size: 28px 28px;
}
.sf-lamp {
  background: radial-gradient(circle at calc(var(--lx) * 1%) calc(var(--ly) * 1%), rgba(125, 211, 252, 0.22) 0%, rgba(56, 189, 248, 0.06) 26%, transparent 54%);
  mix-blend-mode: soft-light;
}
.sf-sweep { background: linear-gradient(90deg, transparent, rgba(186, 230, 253, 0.14) 50%, transparent); mix-blend-mode: screen; }
.sf-ruler-x, .sf-ruler-y { font-family: var(--font-mono); font-size: 9px; color: rgba(244,246,251,0.38); }
.sf-ruler-x { background: repeating-linear-gradient(90deg, rgba(244,246,251,0.22) 0 1px, transparent 1px 1%) bottom / 100% 5px no-repeat; }
.sf-ruler-y { background: repeating-linear-gradient(180deg, rgba(244,246,251,0.22) 0 1px, transparent 1px 1.5%) right / 5px 100% no-repeat; }
.sf-splash-word { font-size: clamp(56px, 10vw, 144px); }
.sf-splash-heat { background: radial-gradient(circle, rgba(56,189,248,0.18) 0%, rgba(56,189,248,0.05) 40%, transparent 70%); }
.sf-spark { background: #bae6fd; box-shadow: 0 0 6px 1px rgba(125,211,252,0.85), 0 0 12px 2px rgba(56,189,248,0.45); }
.sf-ember { text-shadow: 0 0 10px rgba(56,189,248,0.5); }
.sf-forge-root[data-splash='on'] .sf-nav-logo:not(.sf-splash-word) { opacity: 0; }
@media (max-width: 1023.98px), (prefers-reduced-motion: reduce) {
  .sf-splash { display: none !important; }
}
.sf-splash { animation: sf-splash-failsafe 0.35s ease 5.2s forwards; }
@keyframes sf-splash-failsafe { to { opacity: 0; visibility: hidden; } }
`

export function StudyForgeHero({
  brand = { name: 'StudyForge', href: '#top' },
  categories = {},
  categoryOrder = [],
  modules,
  presets,
  defaultPreset,
  theme,
  splashEnabled = true,
  focusActive = false,
  accountLabel = null,
  accountSignedIn = false,
  onCreateRoom,
  onOpenJoinModal,
  onOpenAuthModal,
  onSearchQuery,
  reducedMotion,
  className,
}: StudyForgeProps) {
  const [opened, setOpened] = useState(!splashEnabled)
  const open = useCallback(() => setOpened(true), [])

  const safeTheme: StudyForgeTheme = {
    page: sanitizeCssColor(theme?.page, DEFAULT_THEME.page),
    card: sanitizeCssColor(theme?.card, DEFAULT_THEME.card),
    ink: sanitizeCssColor(theme?.ink, DEFAULT_THEME.ink),
    grey: sanitizeCssColor(theme?.grey, DEFAULT_THEME.grey),
    accent: sanitizeCssColor(theme?.accent, DEFAULT_THEME.accent),
    accentDeep: sanitizeCssColor(theme?.accentDeep, DEFAULT_THEME.accentDeep),
    onAccent: sanitizeCssColor(theme?.onAccent, DEFAULT_THEME.onAccent),
    line: sanitizeCssColor(theme?.line, DEFAULT_THEME.line),
  }

  const rootStyle = {
    '--fg-page': safeTheme.page,
    '--fg-card': safeTheme.card,
    '--fg-ink': safeTheme.ink,
    '--fg-grey': safeTheme.grey,
    '--fg-accent': safeTheme.accent,
    '--fg-accentDeep': safeTheme.accentDeep,
    '--fg-onAccent': safeTheme.onAccent,
    '--fg-line': safeTheme.line,
  } as CSSProperties

  const ctxValue: ContextValue = {
    brand,
    categories: Object.fromEntries(
      Object.entries(categories).map(([id, c]) => [id, { ...c, icon: resolveIcon(c.icon) }])
    ),
    categoryOrder,
    modules: modules.map((mod) => ({ ...mod, icon: resolveIcon(mod.icon) })),
    presets: presets.map((p) => ({ ...p, icon: resolveIcon(p.icon) })),
    defaultPreset: defaultPreset ?? presets[0]?.id ?? 'all',
    splashEnabled,
    focusActive,
    accountLabel,
    accountSignedIn,
    onCreateRoom,
    onOpenJoinModal,
    onOpenAuthModal,
    onSearchQuery,
    reducedProp: reducedMotion,
  }

  return (
    <StudyForgeCtx.Provider value={ctxValue}>
      <style>{SCOPED_CSS}</style>
      <LazyMotion features={domMax}>
        <MotionConfig reducedMotion={reducedMotion ? 'always' : 'user'}>
          <div
            id="top"
            style={rootStyle}
            suppressHydrationWarning
            className={cn(
              'sf-forge-root w-full bg-[var(--fg-page)] text-[var(--fg-ink)]',
              className
            )}
          >
            <OpeningCtx.Provider value={{ opened, open }}>
              <Navbar />
              {presets.length > 0 && <HeroInner />}
              {splashEnabled && <ForgeSplash />}
            </OpeningCtx.Provider>
          </div>
        </MotionConfig>
      </LazyMotion>
    </StudyForgeCtx.Provider>
  )
}

export default StudyForgeHero
