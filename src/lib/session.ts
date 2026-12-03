import { displayName } from "./names"
import type { SessionRoster } from "./types"

export const SESSION_COUNT = 6
export const DRAWS_PER_SESSION = 10

export function emptyRosters(): SessionRoster[] {
  return Array.from({ length: SESSION_COUNT }, (_, index) => ({
    index: index + 1,
    label: `${index + 1}. oturum`,
    participants: [],
  }))
}

export function clampSession(index: number): number {
  if (!Number.isFinite(index)) return 1
  return Math.min(SESSION_COUNT, Math.max(1, Math.round(index)))
}

export function sessionFromFilename(filename: string): { index: number; label: string } {
  const base = filename
    .replace(/\.[^.]+$/, "")
    .replace(/_[0-9a-f]{4}$/i, "")
    .replaceAll("_", " ")
    .replace(/\s+/g, " ")
    .trim()
  const match = base.match(/(\d+)\s*\.\s*oturum(?:\s+(.+))?/i)
  if (!match) return { index: 0, label: displayName(base) }
  const index = clampSession(Number(match[1]))
  const extra = displayName((match[2] ?? "").replace(/^tretek\s+/i, ""))
  const label = extra ? `${index}. oturum · ${extra}` : `${index}. oturum`
  return { index, label }
}
