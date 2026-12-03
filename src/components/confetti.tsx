"use client"

import { useEffect, useRef } from "react"

const COLORS = ["#E8C36A", "#A78BFA", "#22D3EE", "#F472B6", "#F8F4FF", "#FB7185"]

function starPath(
  ctx: CanvasRenderingContext2D,
  r: number,
  stretch: number,
) {
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4
    const radius = i % 2 === 0 ? r : r * 0.38
    const x = Math.cos(angle) * radius * stretch
    const y = Math.sin(angle) * radius
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
}

export function Confetti({ token }: { token: string }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!token) return
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const resize = () => {
      canvas.width = Math.max(1, canvas.clientWidth * dpr)
      canvas.height = Math.max(1, canvas.clientHeight * dpr)
    }
    resize()
    const pieces = Array.from({ length: reduced ? 16 : 88 }, () => ({
      x: 0.15 + Math.random() * 0.7,
      y: -0.05 - Math.random() * 0.45,
      r: 4 + Math.random() * 6,
      vy: 0.0035 + Math.random() * 0.006,
      vx: -0.0022 + Math.random() * 0.0044,
      rot: Math.random() * Math.PI,
      vr: -0.12 + Math.random() * 0.24,
      color: COLORS[Math.floor(Math.random() * COLORS.length)] ?? COLORS[0],
      stretch: 0.45 + Math.random() * 0.8,
    }))
    let frame = 0
    let raf = 0
    const draw = () => {
      resize()
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      let alive = false
      for (const piece of pieces) {
        piece.y += piece.vy
        piece.x += piece.vx
        piece.rot += piece.vr
        if (piece.y < 1.2) alive = true
        ctx.save()
        ctx.translate(piece.x * canvas.width, piece.y * canvas.height)
        ctx.rotate(piece.rot)
        ctx.fillStyle = piece.color ?? COLORS[0]
        starPath(ctx, piece.r, piece.stretch)
        ctx.fill()
        ctx.restore()
      }
      frame += 1
      if (alive && frame < 260) raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [token])

  if (!token) return null
  return <canvas ref={ref} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden />
}
