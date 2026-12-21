'use client'

import { useEffect, useRef, useState } from 'react'
import {
  Circle,
  Download,
  Eraser,
  Minus,
  PenTool,
  Square,
  Trash2,
  Undo2,
} from 'lucide-react'
import type { WhiteboardStroke } from '@/lib/types'
import { whiteboardSceneSchema } from '@/lib/security/validation'

const COLORS = ['#FF814D', '#F5F3EF', '#38BDF8', '#34D399', '#FBBF24', '#A78BFA']
const STORAGE_KEY = 'studyforge-whiteboard-v1'

export function WhiteboardPanel() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [tool, setTool] = useState<'pen' | 'line' | 'rect' | 'circle' | 'eraser'>('pen')
  const [color, setColor] = useState('#FF814D')
  const [size, setSize] = useState(3)
  const [strokes, setStrokes] = useState<WhiteboardStroke[]>([])
  const activeStroke = useRef<WhiteboardStroke | null>(null)

  // Hydrate safely with Zod validation after mount (prevents SSR mismatch & cascading effect render)
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY)
        if (!raw) return
        const parsed = whiteboardSceneSchema.safeParse(JSON.parse(raw))
        if (parsed.success) setStrokes(parsed.data.strokes)
      } catch {
        // Ignore corrupt local scene
      }
    })
    return () => cancelAnimationFrame(raf)
  }, [])

  // Redraw canvas whenever strokes change
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = '#141414'
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    // Subtle dot grid
    ctx.fillStyle = 'rgba(255,255,255,0.06)'
    for (let x = 24; x < canvas.width; x += 28) {
      for (let y = 24; y < canvas.height; y += 28) {
        ctx.fillRect(x, y, 1.5, 1.5)
      }
    }

    const drawStroke = (s: WhiteboardStroke) => {
      if (s.points.length === 0) return
      ctx.save()
      ctx.strokeStyle = s.tool === 'eraser' ? '#141414' : s.color
      ctx.lineWidth = s.tool === 'eraser' ? s.size * 5 : s.size
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.beginPath()

      const start = s.points[0]
      const end = s.points[s.points.length - 1]
      if (s.tool === 'pen' || s.tool === 'eraser') {
        ctx.moveTo(start.x, start.y)
        for (let i = 1; i < s.points.length; i += 1) {
          ctx.lineTo(s.points[i].x, s.points[i].y)
        }
      } else if (s.tool === 'line' || s.tool === 'arrow') {
        ctx.moveTo(start.x, start.y)
        ctx.lineTo(end.x, end.y)
      } else if (s.tool === 'rect') {
        ctx.rect(start.x, start.y, end.x - start.x, end.y - start.y)
      } else if (s.tool === 'circle') {
        const r = Math.hypot(end.x - start.x, end.y - start.y)
        ctx.arc(start.x, start.y, r, 0, Math.PI * 2)
      }
      ctx.stroke()
      ctx.restore()
    }

    strokes.forEach(drawStroke)
    if (activeStroke.current) drawStroke(activeStroke.current)

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ strokes }))
    } catch {
      // Storage full
    }
  }, [strokes])

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!
    const rect = canvas.getBoundingClientRect()
    return {
      x: Math.max(0, Math.min(canvas.width, ((e.clientX - rect.left) / rect.width) * canvas.width)),
      y: Math.max(0, Math.min(canvas.height, ((e.clientY - rect.top) / rect.height) * canvas.height)),
    }
  }

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    const pt = getPoint(e)
    activeStroke.current = {
      id: `s-${Date.now()}`,
      tool,
      color,
      size,
      points: [pt],
    }
  }

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activeStroke.current) return
    const pt = getPoint(e)
    if (activeStroke.current.points.length < 490) {
      activeStroke.current = {
        ...activeStroke.current,
        points:
          activeStroke.current.tool === 'pen' || activeStroke.current.tool === 'eraser'
            ? [...activeStroke.current.points, pt]
            : [activeStroke.current.points[0], pt],
      }
      // Trigger live repaint
      setStrokes((prev) => [...prev])
    }
  }

  const handleUp = () => {
    if (!activeStroke.current) return
    const finished = activeStroke.current
    activeStroke.current = null
    setStrokes((prev) => [...prev.slice(-399), finished])
  }

  const handleExport = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const url = canvas.toDataURL('image/png')
    const a = document.createElement('a')
    a.href = url
    a.download = 'studyforge-whiteboard.png'
    a.click()
  }

  const tools = [
    { id: 'pen' as const, icon: PenTool, label: 'Pen' },
    { id: 'line' as const, icon: Minus, label: 'Line' },
    { id: 'rect' as const, icon: Square, label: 'Box' },
    { id: 'circle' as const, icon: Circle, label: 'Circle' },
    { id: 'eraser' as const, icon: Eraser, label: 'Eraser' },
  ]

  return (
    <div className="sf-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {tools.map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTool(id)}
              title={label}
              className={`sf-focus inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                tool === id
                  ? 'border-[#FF814D] bg-[#FF814D] text-[#141414]'
                  : 'border-white/15 bg-[#141414] text-[#F5F3EF] hover:border-white/30'
              }`}
            >
              <Icon className="size-3.5" />
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Color ${c}`}
                onClick={() => setColor(c)}
                className={`size-5 cursor-pointer rounded-full border-2 transition-transform ${
                  color === c ? 'scale-115 border-white' : 'border-transparent'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
          <input
            type="range"
            min={2}
            max={12}
            value={size}
            onChange={(e) => setSize(Number(e.target.value))}
            aria-label="Brush size"
            className="w-16 accent-[#FF814D]"
          />
          <button
            type="button"
            onClick={() => setStrokes((prev) => prev.slice(0, -1))}
            title="Undo"
            className="sf-focus grid size-8 cursor-pointer place-items-center rounded-lg border border-white/15 text-[#AAA7A3] hover:text-white"
          >
            <Undo2 className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setStrokes([])}
            title="Clear canvas"
            className="sf-focus grid size-8 cursor-pointer place-items-center rounded-lg border border-white/15 text-[#AAA7A3] hover:border-red-500/40 hover:text-red-400"
          >
            <Trash2 className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={handleExport}
            title="Download PNG (no SVG XSS)"
            className="sf-focus inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#FF814D] px-3 py-1.5 text-xs font-bold text-[#141414]"
          >
            <Download className="size-3.5" />
            PNG
          </button>
        </div>
      </div>

      <div className="relative bg-[#141414] p-2">
        <canvas
          ref={canvasRef}
          width={1120}
          height={460}
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerCancel={handleUp}
          className="h-[340px] w-full cursor-crosshair touch-none rounded-[12px] border border-white/10 sm:h-[420px]"
        />
        <p className="mt-2 px-2 font-mono text-[10px] text-[#AAA7A3]">
          Sketch graphs, DP tables, or ER diagrams · Zod-validated JSON ({strokes.length}/400 strokes) · Exports as safe PNG (no raw SVG XSS) · Supabase Realtime sync ready.
        </p>
      </div>
    </div>
  )
}
