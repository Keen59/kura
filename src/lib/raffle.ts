import { createId, displayName, formatIstanbul } from "./names"
import { SAMPLE_PEOPLE } from "./sample"
import { clampSession, DRAWS_PER_SESSION, emptyRosters } from "./session"
import { displayStudentId, looksLikeStudentId, normalizeStudentId } from "./student"
import type { ImportResult, Participant, PersonRow, Prize, RaffleState, SessionRoster, Winner } from "./types"

export function emptyState(): RaffleState {
  return {
    title: "Yazılımcı gecesi",
    formUrl: "",
    sheetUrl: "",
    autoSync: true,
    sound: true,
    repeatWinners: false,
    session: 1,
    rosters: emptyRosters(),
    prizes: [],
    participants: [],
    winners: [],
    dismissed: [],
    usingSample: false,
  }
}

export function paddedRosters(rosters: SessionRoster[] | undefined): SessionRoster[] {
  const incoming = Array.isArray(rosters) ? rosters : []
  return emptyRosters().map((slot) => {
    const found = incoming.find((roster) => roster.index === slot.index)
    if (!found) return slot
    return {
      index: slot.index,
      label: found.label.trim() || slot.label,
      participants: Array.isArray(found.participants) ? found.participants : [],
    }
  })
}

export function syncRoster(state: RaffleState): RaffleState {
  const rosters = paddedRosters(state.rosters).map((roster) =>
    roster.index === state.session ? { ...roster, participants: state.participants } : roster,
  )
  return { ...state, rosters }
}

export function selectSession(state: RaffleState, index: number): RaffleState {
  const saved = syncRoster(state)
  const session = clampSession(index)
  const roster = paddedRosters(saved.rosters).find((item) => item.index === session)
  return openSessionDraws({
    ...saved,
    session,
    participants: roster?.participants ?? [],
    usingSample: false,
  })
}

export function sessionWinners(state: RaffleState): Winner[] {
  return state.winners.filter((winner) => winner.session === state.session)
}

export function eligible(state: RaffleState): Participant[] {
  const won = state.repeatWinners ? new Set<string>() : new Set(state.winners.map((winner) => winner.key))
  const seen = new Set<string>()
  const pool: Participant[] = []
  for (const person of state.participants) {
    if (won.has(person.key) || seen.has(person.key)) continue
    seen.add(person.key)
    pool.push(person)
  }
  return pool
}

export function fairIndex(length: number, random: () => number): number {
  if (length <= 1) return 0
  const limit = Math.floor(0x100000000 / length) * length
  for (let attempt = 0; attempt < 8; attempt++) {
    const value = random() >>> 0
    if (value < limit) return value % length
  }
  return (random() >>> 0) % length
}

export function randomUint32(): number {
  const buffer = new Uint32Array(1)
  crypto.getRandomValues(buffer)
  return buffer[0] ?? 0
}

export function pickOne<T>(items: T[], random: () => number = randomUint32): T | null {
  if (items.length === 0) return null
  return items[fairIndex(items.length, random)] ?? null
}

export function activePrize(state: RaffleState): Prize | null {
  for (const prize of state.prizes) {
    const won = sessionWinners(state).filter((winner) => winner.prizeId === prize.id).length
    if (won < prize.slots) return prize
  }
  return null
}

export function ensurePrize(state: RaffleState): { state: RaffleState; prize: Prize } {
  const current = activePrize(state)
  if (current) return { state, prize: current }
  const extras = state.prizes.filter((prize) => prize.name.startsWith("Ek ödül")).length
  const prize: Prize = {
    id: createId(),
    name: state.prizes.length === 0 ? "Ödül" : `Ek ödül ${extras + 1}`,
    slots: 1,
  }
  return { state: { ...state, prizes: [...state.prizes, prize] }, prize }
}

export function confirmWinner(
  state: RaffleState,
  participant: Participant,
  prize: Prize,
  at = new Date().toISOString(),
): RaffleState {
  if (!state.repeatWinners && state.winners.some((winner) => winner.key === participant.key)) return state
  const winner: Winner = {
    id: createId(),
    participantId: participant.id,
    name: participant.name,
    studentId: participant.studentId,
    key: participant.key,
    prizeId: prize.id,
    prizeName: prize.name,
    session: state.session,
    at,
  }
  return { ...state, winners: [...state.winners, winner] }
}

export function nextSession(state: RaffleState): RaffleState {
  return selectSession(state, state.session + 1)
}

export function loadSession(
  state: RaffleState,
  index: number,
  label: string,
  rows: PersonRow[],
): { state: RaffleState; result: ImportResult } {
  const session = clampSession(index)
  const saved = syncRoster({ ...state, usingSample: false })
  const built = mergeParticipants(
    { ...saved, participants: [], dismissed: [], session },
    rows,
  )
  const rosters = paddedRosters(built.state.rosters).map((roster) =>
    roster.index === session ? { ...roster, label: label.trim() || roster.label } : roster,
  )
  return {
    state: openSessionDraws({
      ...built.state,
      dismissed: saved.dismissed,
      usingSample: false,
      rosters,
    }),
    result: built.result,
  }
}

export function undoLastWinner(state: RaffleState): RaffleState {
  if (state.winners.length === 0) return state
  return { ...state, winners: state.winners.slice(0, -1) }
}

export function withSampleList(state: RaffleState): RaffleState {
  const participants = SAMPLE_PEOPLE.map((person) => ({
    id: createId(),
    name: person.name,
    detail: "",
    studentId: person.studentId,
    key: normalizeStudentId(person.studentId),
  }))
  return openSessionDraws(
    syncRoster({
      ...state,
      usingSample: true,
      winners: [],
      dismissed: [],
      session: 1,
      participants,
      rosters: emptyRosters(),
    }),
  )
}

export function mergeParticipants(
  state: RaffleState,
  rows: PersonRow[],
): { state: RaffleState; result: ImportResult } {
  const base: RaffleState = state.usingSample
    ? { ...state, participants: [], winners: [], dismissed: [], usingSample: false }
    : state
  const dismissed = new Set(base.dismissed)
  const participants = [...base.participants]
  const keys = new Set(participants.map((person) => person.key))
  let added = 0
  let merged = 0
  let skipped = 0

  for (const row of rows) {
    const name = displayName(row.name)
    const studentId = displayStudentId(row.studentId)
    const key = normalizeStudentId(studentId)
    if (!name) {
      skipped++
      continue
    }
    if (!looksLikeStudentId(studentId)) {
      skipped++
      continue
    }
    if (dismissed.has(key) || keys.has(key)) {
      merged++
      continue
    }
    keys.add(key)
    participants.push({
      id: createId(),
      name,
      detail: row.detail.trim(),
      studentId,
      key,
    })
    added++
  }

  return {
    state: syncRoster({ ...base, participants }),
    result: { added, merged, skipped },
  }
}

export function addParticipant(
  state: RaffleState,
  name: string,
  studentId: string,
  detail = "",
): { state: RaffleState; error?: string } {
  const display = displayName(name)
  const number = displayStudentId(studentId)
  const key = normalizeStudentId(number)
  if (!display) return { state, error: "İsim yaz." }
  if (!looksLikeStudentId(number)) return { state, error: "Öğrenci numarası yaz." }
  if (!state.repeatWinners && state.winners.some((winner) => winner.key === key)) {
    return { state, error: "Bu numara zaten çıktı." }
  }
  const base: RaffleState = state.usingSample
    ? { ...state, participants: [], winners: [], dismissed: [], usingSample: false }
    : state
  if (base.participants.some((person) => person.key === key)) {
    return { state: base, error: "Bu numara zaten listede." }
  }
  return {
    state: syncRoster({
      ...base,
      dismissed: base.dismissed.filter((item) => item !== key),
      participants: [
        ...base.participants,
        { id: createId(), name: display, detail: detail.trim(), studentId: number, key },
      ],
    }),
  }
}

export function renameParticipant(
  state: RaffleState,
  id: string,
  name: string,
): { state: RaffleState; error?: string } {
  const display = displayName(name)
  if (!display) return { state, error: "İsim boş olamaz." }
  return {
    state: syncRoster({
      ...state,
      participants: state.participants.map((person) =>
        person.id === id ? { ...person, name: display } : person,
      ),
    }),
  }
}

export function openSessionDraws(state: RaffleState, count = DRAWS_PER_SESSION): RaffleState {
  let next = state
  while (next.prizes.length < count) {
    next = addPrize(next, `${next.prizes.length + 1}. çekiliş`)
  }
  return next
}

export function removeParticipant(state: RaffleState, id: string): RaffleState {
  const person = state.participants.find((item) => item.id === id)
  if (!person) return state
  return syncRoster({
    ...state,
    participants: state.participants.filter((item) => item.id !== id),
    dismissed: state.dismissed.includes(person.key)
      ? state.dismissed
      : [...state.dismissed, person.key],
  })
}

export function updatePrize(
  state: RaffleState,
  id: string,
  patch: Partial<Pick<Prize, "name" | "slots">>,
): RaffleState {
  return {
    ...state,
    prizes: state.prizes.map((prize) => {
      if (prize.id !== id) return prize
      const name = patch.name === undefined ? prize.name : displayName(patch.name)
      const slots =
        patch.slots === undefined ? prize.slots : Math.min(30, Math.max(1, Math.round(patch.slots)))
      return { ...prize, name, slots }
    }),
  }
}

export function addPrize(state: RaffleState, name: string, slots = 1): RaffleState {
  const display = displayName(name)
  if (!display) return state
  return {
    ...state,
    prizes: [
      ...state.prizes,
      { id: createId(), name: display, slots: Math.min(30, Math.max(1, Math.round(slots))) },
    ],
  }
}

export function removePrize(state: RaffleState, id: string): RaffleState {
  return {
    ...state,
    prizes: state.prizes.filter((prize) => prize.id !== id),
    winners: state.winners.filter((winner) => winner.prizeId !== id),
  }
}

export function movePrize(state: RaffleState, id: string, direction: -1 | 1): RaffleState {
  const index = state.prizes.findIndex((prize) => prize.id === id)
  const next = index + direction
  if (index < 0 || next < 0 || next >= state.prizes.length) return state
  const prizes = [...state.prizes]
  const [item] = prizes.splice(index, 1)
  if (!item) return state
  prizes.splice(next, 0, item)
  return { ...state, prizes }
}

export function winnersCsv(winners: Winner[]): string {
  const lines = [
    ["Oturum", "Ödül", "İsim", "Öğrenci no", "Saat (İstanbul)"],
    ...winners.map((winner) => [
      String(winner.session),
      winner.prizeName,
      winner.name,
      winner.studentId,
      formatIstanbul(winner.at, true) || winner.at,
    ]),
  ]
  return `\uFEFF${lines.map((row) => row.map(csvCell).join(",")).join("\r\n")}`
}

function csvCell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value
  if (/[",\n\r]/.test(safe)) return `"${safe.replaceAll('"', '""')}"`
  return safe
}

export function buildReel(names: string[], winner: string, steps?: number): string[] {
  const unique = names.length > 0 ? names : [winner]
  const count = steps ?? Math.min(48, Math.max(24, 16 + unique.length))
  const reel: string[] = []
  for (let i = 0; i < count - 1; i++) {
    let pick = unique[Math.floor(Math.random() * unique.length)] ?? winner
    const previous = reel[reel.length - 1]
    if (pick === previous && unique.length > 1) {
      const index = unique.indexOf(pick)
      pick = unique[(index + 1) % unique.length] ?? winner
    }
    reel.push(pick)
  }
  reel.push(winner)
  return reel
}

export function frameDelay(index: number, total: number): number {
  const t = index / Math.max(1, total - 1)
  return Math.round(18 + Math.pow(t, 2.7) * 260)
}
