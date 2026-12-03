export const MAX_SLICES = 12

export const SLICE_FILL = ["#2a1c12", "#c9a227", "#17110c", "#f0d9a0", "#6e2e22", "#e6c27a"] as const
export const SLICE_INK = ["#f6edd9", "#1c140c", "#f6edd9", "#1c140c", "#f6edd9", "#1c140c"] as const

export function shuffle<T>(items: T[]): T[] {
  const next = [...items]
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const a = next[i]
    const b = next[j]
    if (a === undefined || b === undefined) continue
    next[i] = b
    next[j] = a
  }
  return next
}

export function buildSlices(names: string[], winner?: string | null, max = MAX_SLICES): string[] {
  const unique = [...new Set(names.map((name) => name.trim()).filter(Boolean))]
  if (unique.length === 0) return ["Hazır", "Hazır", "Hazır", "Hazır", "Hazır", "Hazır"]
  if (unique.length === 1) return Array.from({ length: 8 }, () => unique[0] ?? "Hazır")
  if (unique.length <= max) return unique
  const rest = shuffle(unique.filter((name) => name !== winner))
  const picked = rest.slice(0, winner && unique.includes(winner) ? max - 1 : max)
  if (winner && unique.includes(winner)) {
    picked.splice(Math.floor(Math.random() * (picked.length + 1)), 0, winner)
  }
  return picked.slice(0, max)
}

export function sliceAngle(count: number): number {
  return 360 / Math.max(1, count)
}

export function landingRemainder(index: number, count: number, jitter = 0): number {
  const slice = sliceAngle(count)
  const base = ((count - index) % count) * slice
  return base + jitter * slice * 0.34
}

export function forwardTarget(from: number, remainder: number, spins = 6): number {
  const start = from
  const mod = ((remainder % 360) + 360) % 360
  const origin = ((start % 360) + 360) % 360
  let delta = mod - origin
  if (delta < 0) delta += 360
  return start + spins * 360 + delta
}

export function sliceAtPointer(rotationDeg: number, count: number): number {
  const n = Math.max(1, count)
  const slice = sliceAngle(n)
  const normalized = ((rotationDeg % 360) + 360) % 360
  const steps = normalized / slice
  return (n - Math.round(steps) + n) % n
}

export function polar(cx: number, cy: number, r: number, angleDeg: number): { x: number; y: number } {
  const a = (angleDeg * Math.PI) / 180
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }
}

export function slicePath(
  cx: number,
  cy: number,
  inner: number,
  outer: number,
  startDeg: number,
  endDeg: number,
): string {
  const large = endDeg - startDeg > 180 ? 1 : 0
  const a = polar(cx, cy, outer, startDeg)
  const b = polar(cx, cy, outer, endDeg)
  const c = polar(cx, cy, inner, endDeg)
  const d = polar(cx, cy, inner, startDeg)
  return `M ${a.x} ${a.y} A ${outer} ${outer} 0 ${large} 1 ${b.x} ${b.y} L ${c.x} ${c.y} A ${inner} ${inner} 0 ${large} 0 ${d.x} ${d.y} Z`
}

export function easeOutCubic(t: number): number {
  return 1 - (1 - t) ** 3
}

export function shortLabel(name: string, slices: number): string {
  const max = slices > 10 ? 8 : slices > 6 ? 12 : 18
  const trimmed = name.trim()
  if (trimmed.length <= max) return trimmed
  return `${trimmed.slice(0, Math.max(1, max - 1))}…`
}

export function sliceCaption(name: string, slices: number): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const first = parts[0] ?? name
  if (slices > 8) return shortLabel(first, slices)
  if (slices > 4 && parts.length > 1) {
    const last = parts.at(-1) ?? ""
    return shortLabel(`${first} ${last.slice(0, 1)}.`, slices)
  }
  return shortLabel(name, slices)
}
