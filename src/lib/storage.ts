import { emptyState, paddedRosters } from "./raffle"
import { clampSession } from "./session"
import type { Participant, Prize, RaffleState, SessionRoster, Winner } from "./types"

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
    const session = Number.isFinite(record.session) ? clampSession(Number(record.session)) : 1
    let participants = Array.isArray(record.participants)
      ? record.participants.filter(isParticipant).map(cleanPerson)
      : []
    let rosters = paddedRosters(Array.isArray(record.rosters) ? record.rosters.filter(isRoster) : []).map(
      (roster) => ({
        ...roster,
        participants: roster.participants.filter(isParticipant).map(cleanPerson),
      }),
    )
    if (participants.length > 0 && rosters.every((roster) => roster.participants.length === 0)) {
      rosters = rosters.map((roster) => (roster.index === session ? { ...roster, participants } : roster))
    }
    if (participants.length === 0) {
      participants = rosters.find((roster) => roster.index === session)?.participants ?? []
    }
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
      repeatWinners: record.repeatWinners === true,
      session,
      prizes: Array.isArray(record.prizes) ? record.prizes.filter(isPrize).map(cleanPrize) : [],
      participants,
      rosters,
      winners: Array.isArray(record.winners)
        ? record.winners.filter(isWinner).map((winner) => ({
            ...winner,
            participantId: winner.participantId ?? "",
            prizeName: winner.prizeName ?? "Ödül",
            studentId: typeof winner.studentId === "string" ? winner.studentId : "",
            session: Number.isFinite(winner.session) ? clampSession(Number(winner.session)) : 1,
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

function cleanPerson(person: Participant): Participant {
  return {
    ...person,
    detail: typeof person.detail === "string" ? person.detail : "",
    studentId: typeof person.studentId === "string" ? person.studentId : "",
  }
}

function isRoster(value: unknown): value is SessionRoster {
  if (!value || typeof value !== "object") return false
  const item = value as SessionRoster
  return Number.isFinite(item.index) && typeof item.label === "string" && Array.isArray(item.participants)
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
