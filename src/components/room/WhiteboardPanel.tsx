'use client'

import { useEffect, useRef, useState } from 'react'
import { Circle, Download, Eraser, Minus, PenTool, Square, Trash2, Undo2 } from 'lucide-react'
import type { WhiteboardStroke } from '@/lib/types'

const COLORS = ['#38BDF8', '#F4F6FB', '#34D399', '#FBBF24', '#A78BFA', '#F472B6']

interface Props {
  strokes: WhiteboardStroke[]
  onStrokesChange: (next: WhiteboardStroke[]) => void
}

export function WhiteboardPanel({ strokes, onStrokesChange }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [tool, setTool] = useState<'pen' | 'line' | 'rect' | 'circle' | 'eraser'>('pen')
  const [color, setColor] = useState('#38BDF8')
  const [size, setSize] = useState(3)
  const [draftStroke, setDraftStroke] = useState<WhiteboardStroke | null>(null)
  const drawingRef = useRef<WhiteboardStroke | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = '#000000'
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    ctx.fillStyle = 'rgba(148,163,184,0.12)'
    for (let x = 24; x < canvas.width; x += 28) {
      for (let y = 24; y < canvas.height; y += 28) {
        ctx.fillRect(x, y, 1.5, 1.5)
      }
    }

    const drawStroke = (s: WhiteboardStroke) => {
      if (s.points.length === 0) return
      ctx.save()
      ctx.strokeStyle = s.tool === 'eraser' ? '#000000' : s.color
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
    if (draftStroke) drawStroke(draftStroke)
  }, [strokes, draftStroke])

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
    const next: WhiteboardStroke = {
      id: `s-${Date.now()}`,
      tool,
      color,
      size,
      points: [getPoint(e)],
    }
    drawingRef.current = next
    setDraftStroke(next)
  }

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return
    const pt = getPoint(e)
    if (drawingRef.current.points.length >= 490) return
    const next: WhiteboardStroke = {
      ...drawingRef.current,
      points:
        drawingRef.current.tool === 'pen' || drawingRef.current.tool === 'eraser'
          ? [...drawingRef.current.points, pt]
          : [drawingRef.current.points[0], pt],
    }
    drawingRef.current = next
    setDraftStroke(next)
  }

  const handleUp = () => {
    if (!drawingRef.current) return
    const finished = drawingRef.current
    drawingRef.current = null
    setDraftStroke(null)
    onStrokesChange([...strokes.slice(-399), finished])
  }

  const handleExport = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const a = document.createElement('a')
    a.href = canvas.toDataURL('image/png')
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
                  ? 'border-[#38BDF8] bg-[#38BDF8] text-[#08121F]'
                  : 'border-white/15 bg-[#000000] text-[#F4F6FB] hover:border-white/30'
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
            className="w-16 accent-[#38BDF8]"
          />
          <button
            type="button"
            onClick={() => onStrokesChange(strokes.slice(0, -1))}
            title="Undo"
            className="sf-focus grid size-8 cursor-pointer place-items-center rounded-lg border border-white/15 text-[#9AA4B2] hover:text-white"
          >
            <Undo2 className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onStrokesChange([])}
            title="Clear canvas"
            className="sf-focus grid size-8 cursor-pointer place-items-center rounded-lg border border-white/15 text-[#9AA4B2] hover:border-red-500/40 hover:text-red-400"
          >
            <Trash2 className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="sf-focus inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#38BDF8] px-3 py-1.5 text-xs font-bold text-[#08121F]"
          >
            <Download className="size-3.5" />
            Save PNG
          </button>
        </div>
      </div>

      <div className="bg-[#000000] p-2">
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
      </div>
    </div>
  )
}
