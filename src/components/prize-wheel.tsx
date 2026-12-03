"use client"

import { useEffect, useRef, useState } from "react"
import {
  SLICE_FILL,
  SLICE_INK,
  SLICE_WIN,
  SLICE_WIN_INK,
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
const OUTER = 102
const INNER = 48

export function PrizeWheel({
  slices,
  winnerName,
  winnerIndex,
  spinning,
  spinKey,
  sound,
  onLanded,
}: {
  slices: string[]
  winnerName: string | null
  winnerIndex?: number | null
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
    const resolvedWinner =
      winnerIndex != null && winnerIndex >= 0
        ? winnerIndex
        : Math.max(0, winnerName ? slices.findIndex((name) => name === winnerName) : 0)
    const from = rotationRef.current
    const jitter = reduced ? 0 : Math.random() * 2 - 1
    const target = forwardTarget(
      from,
      landingRemainder(resolvedWinner, slices.length, jitter),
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
  }, [onLanded, slices, sound, spinKey, spinning, winnerIndex, winnerName])

  const slice = sliceAngle(Math.max(1, slices.length))
  const gap = Math.min(1.6, slice * 0.08)
  const isWon = (index: number, name: string) =>
    Boolean(
      !spinning &&
        winnerName &&
        (winnerIndex == null ? name === winnerName : index === winnerIndex),
    )

  return (
    <div className="kura-wheel relative mx-auto aspect-square w-[min(86vw,20rem)] sm:w-[min(42vh,25rem)]">
      <div className="kura-wheel-glow pointer-events-none absolute inset-[-12%] rounded-full" />
      <div className="kura-wheel-ring pointer-events-none absolute inset-0 rounded-full" />
      <div className="pointer-events-none absolute inset-[3.5%] overflow-hidden rounded-full">
        <svg
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          className="h-full w-full"
          style={{ transform: `rotate(${rotation}deg)` }}
        >
          <defs>
            <radialGradient id="kura-disc-glass" cx="50%" cy="42%" r="68%">
              <stop offset="0%" stopColor="white" stopOpacity="0.1" />
              <stop offset="55%" stopColor="white" stopOpacity="0.02" />
              <stop offset="100%" stopColor="white" stopOpacity="0" />
            </radialGradient>
          </defs>
          {slices.map((name, index) => {
            const start = -90 - slice / 2 + index * slice + gap / 2
            const end = start + slice - gap
            const won = isWon(index, name)
            const fill = won ? SLICE_WIN : SLICE_FILL[index % SLICE_FILL.length]
            return (
              <path
                key={`fill-${name}-${index}`}
                d={slicePath(CX, CY, INNER, OUTER, start, end)}
                fill={fill}
              />
            )
          })}
          <path d={slicePath(CX, CY, INNER, OUTER, -90, 269.9)} fill="url(#kura-disc-glass)" />
          {slices.map((name, index) => {
            const start = -90 - slice / 2 + index * slice + gap / 2
            const end = start + slice - gap
            const mid = start + (end - start) / 2
            const won = isWon(index, name)
            const ink = won ? SLICE_WIN_INK : SLICE_INK[index % SLICE_INK.length]
            const pos = polar(CX, CY, slices.length > 16 ? 84 : slices.length > 8 ? 80 : 76, mid)
            const label = sliceCaption(name, slices.length)
            return (
              <g key={`label-${name}-${index}`}>
                {won ? (
                  <path
                    d={slicePath(CX, CY, INNER, OUTER, start, end)}
                    fill="none"
                    stroke="#e8c36a"
                    strokeWidth={slices.length > 24 ? 0.6 : 1.1}
                    strokeOpacity="0.85"
                  />
                ) : null}
                {label ? (
                  <text
                    x={pos.x}
                    y={pos.y}
                    fill={ink}
                    fontSize={slices.length > 24 ? 5.5 : slices.length > 16 ? 6.5 : slices.length > 10 ? 7.6 : slices.length > 6 ? 8.6 : 10}
                    fontWeight={600}
                    letterSpacing="0.04em"
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className="font-display"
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
      <div className="kura-wheel-pointer" aria-hidden />
      <div className="kura-wheel-hub">
        <span className="font-display text-[10px] font-medium tracking-[0.28em] text-primary uppercase sm:text-[11px]">
          {spinning ? "Kura" : winnerName ? "Kazandı" : "Kura"}
        </span>
      </div>
    </div>
  )
}
