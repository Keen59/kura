import { emptyState } from "./raffle"
import type { Participant, Prize, RaffleState, Winner } from "./types"

const KEY = "kura.v1"
const listeners = new Set<() => void>()
let snapshot = ""
let hydrated = false

export function subscribeState(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getStateSnapshot(): string {
  if (!hydrated && typeof window !== "undefined") {
    snapshot = window.localStorage.getItem(KEY) ?? ""
    hydrated = true
  }
  return snapshot
}

export function getServerStateSnapshot(): string {
  return ""
}

export function writeState(state: RaffleState): void {
  snapshot = JSON.stringify(state)
  hydrated = true
  window.localStorage.setItem(KEY, snapshot)
  listeners.forEach((listener) => listener())
}

export function parseSnapshot(raw: string): RaffleState {
  if (!raw) return emptyState()
  try {
    const data: unknown = JSON.parse(raw)
    if (!data || typeof data !== "object") return emptyState()
    const record = data as Partial<RaffleState>
    return {
      ...emptyState(),
      title:
        typeof record.title === "string" &&
        record.title.trim() &&
        record.title !== "Etkinlik çekilişi"
          ? record.title
          : emptyState().title,
      formUrl: typeof record.formUrl === "string" ? record.formUrl : "",
      sheetUrl: typeof record.sheetUrl === "string" ? record.sheetUrl : "",
      autoSync: record.autoSync !== false,
      sound: record.sound !== false,
      session: Number.isFinite(record.session) ? Math.max(1, Math.round(Number(record.session))) : 1,
      prizes: Array.isArray(record.prizes) ? record.prizes.filter(isPrize).map(cleanPrize) : [],
      participants: Array.isArray(record.participants)
        ? record.participants.filter(isParticipant).map((person) => ({
            ...person,
            detail: typeof person.detail === "string" ? person.detail : "",
            studentId: typeof person.studentId === "string" ? person.studentId : "",
          }))
        : [],
      winners: Array.isArray(record.winners)
        ? record.winners.filter(isWinner).map((winner) => ({
            ...winner,
            participantId: winner.participantId ?? "",
            prizeName: winner.prizeName ?? "Ödül",
            studentId: typeof winner.studentId === "string" ? winner.studentId : "",
            session: Number.isFinite(winner.session) ? Math.max(1, Math.round(Number(winner.session))) : 1,
            at: winner.at ?? "",
          }))
        : [],
      dismissed: Array.isArray(record.dismissed)
        ? record.dismissed.filter((item): item is string => typeof item === "string")
        : [],
      usingSample: record.usingSample === true,
    }
  } catch {
    return emptyState()
  }
}

function isParticipant(value: unknown): value is Participant {
  if (!value || typeof value !== "object") return false
  const item = value as Participant
  return typeof item.id === "string" && typeof item.name === "string" && typeof item.key === "string"
}

function isPrize(value: unknown): value is Prize {
  if (!value || typeof value !== "object") return false
  const item = value as Prize
  return typeof item.id === "string" && typeof item.name === "string"
}

function cleanPrize(prize: Prize): Prize {
  const slots = Number.isFinite(prize.slots) ? Math.min(30, Math.max(1, Math.round(prize.slots))) : 1
  return { id: prize.id, name: prize.name, slots }
}

function isWinner(value: unknown): value is Winner {
  if (!value || typeof value !== "object") return false
  const item = value as Winner
  return (
    typeof item.id === "string" &&
    typeof item.name === "string" &&
    typeof item.key === "string" &&
    typeof item.prizeId === "string"
  )
}
