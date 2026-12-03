"use client"

import { useEffect, useRef, useState } from "react"
import {
  SLICE_FILL,
  SLICE_INK,
  SLICE_WIN,
  easeOutCubic,
  forwardTarget,
  landingRemainder,
  polar,
  sliceCaption,
  sliceAngle,
  sliceAtPointer,
  slicePath,
} from "@/lib/wheel"
import { playTick } from "@/lib/sound"

const SIZE = 220
const CX = 110
const CY = 110
const OUTER = 104
const INNER = 28

export function PrizeWheel({
  slices,
  winnerName,
  spinning,
  spinKey,
  sound,
  onLanded,
}: {
  slices: string[]
  winnerName: string | null
  spinning: boolean
  spinKey: string
  sound: boolean
  onLanded: () => void
}) {
  const [rotation, setRotation] = useState(0)
  const rotationRef = useRef(0)
  const landed = useRef("")

  useEffect(() => {
    rotationRef.current = rotation
  }, [rotation])

  useEffect(() => {
    if (!spinning || !spinKey || slices.length === 0) return
    if (landed.current === spinKey) return
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const winnerIndex = Math.max(
      0,
      winnerName ? slices.findIndex((name) => name === winnerName) : 0,
    )
    const from = rotationRef.current
    const jitter = reduced ? 0 : Math.random() * 2 - 1
    const target = forwardTarget(
      from,
      landingRemainder(winnerIndex, slices.length, jitter),
      reduced ? 1 : 6,
    )
    const duration = reduced ? 420 : 5600
    const start = performance.now()
    let frame = 0
    let lastSlice = sliceAtPointer(from, slices.length)
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const angle = from + (target - from) * easeOutCubic(t)
      rotationRef.current = angle
      setRotation(angle)
      const current = sliceAtPointer(angle, slices.length)
      if (current !== lastSlice) {
        lastSlice = current
        if (sound && !reduced) playTick(t * 40, 40)
      }
      if (t < 1) {
        frame = requestAnimationFrame(tick)
        return
      }
      landed.current = spinKey
      onLanded()
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [onLanded, slices, sound, spinKey, spinning, winnerName])

  const slice = sliceAngle(Math.max(1, slices.length))
  const lights = Array.from({ length: 14 }, (_, i) => i)

  return (
    <div className="kura-wheel relative mx-auto aspect-square w-[min(86vw,19rem)] sm:w-[min(40vh,24rem)]">
      <div className="kura-wheel-glow pointer-events-none absolute inset-[-14%] rounded-full" />
      <div className="kura-wheel-orbit pointer-events-none absolute inset-[-7%] rounded-full" />
      <div className="kura-wheel-frame absolute inset-0 rounded-full" />
      <div className="pointer-events-none absolute inset-[4.6%] overflow-hidden rounded-full">
        <svg
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          className="h-full w-full"
          style={{ transform: `rotate(${rotation}deg)` }}
        >
          <defs>
            <radialGradient id="kura-slice-shine" cx="50%" cy="30%" r="70%">
              <stop offset="0%" stopColor="white" stopOpacity="0.18" />
              <stop offset="55%" stopColor="white" stopOpacity="0" />
            </radialGradient>
          </defs>
          {slices.map((name, index) => {
            const start = -90 - slice / 2 + index * slice
            const end = start + slice
            const mid = start + slice / 2
            const fill = SLICE_FILL[index % SLICE_FILL.length]
            const ink = SLICE_INK[index % SLICE_INK.length]
            const pos = polar(CX, CY, slices.length > 16 ? 82 : slices.length > 8 ? 78 : 70, mid)
            const won = Boolean(winnerName && name === winnerName && !spinning)
            const label = sliceCaption(name, slices.length)
            return (
              <g key={`${name}-${index}`}>
                <path
                  d={slicePath(CX, CY, INNER, OUTER, start, end)}
                  fill={fill}
                  stroke="rgba(248,244,255,0.28)"
                  strokeWidth={slices.length > 24 ? 0.25 : 0.45}
                />
                <path d={slicePath(CX, CY, INNER, OUTER, start, end)} fill="url(#kura-slice-shine)" />
                {won ? (
                  <path
                    d={slicePath(CX, CY, INNER, OUTER, start, end)}
                    fill="none"
                    stroke={SLICE_WIN}
                    strokeWidth={slices.length > 24 ? 0.7 : 1.6}
                  />
                ) : null}
                {label ? (
                  <text
                    x={pos.x}
                    y={pos.y}
                    fill={ink}
                    fontSize={slices.length > 24 ? 5.5 : slices.length > 16 ? 6.5 : slices.length > 10 ? 8 : slices.length > 6 ? 9.2 : 11}
                    fontWeight={700}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    transform={`rotate(${mid + 90} ${pos.x} ${pos.y})`}
                  >
                    {label}
                  </text>
                ) : null}
              </g>
            )
          })}
        </svg>
      </div>
      {lights.map((light) => {
        const angle = (360 / lights.length) * light - 90
        const p = polar(50, 50, 48.6, angle)
        return (
          <span
            key={light}
            className={`kura-wheel-peg absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full ${
              spinning ? "kura-wheel-peg-spin" : ""
            }`}
            style={{
              left: `${p.x}%`,
              top: `${p.y}%`,
              animationDelay: `${light * 90}ms`,
            }}
          />
        )
      })}
      <div className="kura-wheel-pointer" aria-hidden />
      <div className="kura-wheel-hub">
        <span className="font-display text-[11px] font-semibold tracking-[0.22em] text-[#140c22] uppercase sm:text-xs">
          {spinning ? "Kura" : winnerName ? "Kazandı" : "Kura"}
        </span>
      </div>
    </div>
  )
}
