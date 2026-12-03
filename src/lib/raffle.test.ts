import assert from "node:assert/strict"
import test from "node:test"
import { normalizeStudentId } from "./student"
import {
  activePrize,
  addParticipant,
  buildReel,
  confirmWinner,
  eligible,
  emptyState,
  ensurePrize,
  fairIndex,
  frameDelay,
  loadSession,
  mergeParticipants,
  nextSession,
  pickOne,
  removeParticipant,
  selectSession,
  undoLastWinner,
} from "./raffle"
import type { PersonRow, Prize } from "./types"

const rows: PersonRow[] = [
  { name: "Ayşe Yılmaz", detail: "ayse@example.com", studentId: "2020123001" },
  { name: "ayşe   yılmaz", detail: "ayse@example.com", studentId: "2020123001" },
  { name: "Mehmet Kaya", detail: "", studentId: "2020123002" },
  { name: "İrem Çetin", detail: "irem@example.com", studentId: "2020123003" },
]

test("the same student number is one ticket, even if the name differs", () => {
  const { state, result } = mergeParticipants(emptyState(), rows)
  assert.equal(state.participants.length, 3)
  assert.equal(result.added, 3)
  assert.equal(result.merged, 1)
  assert.equal(normalizeStudentId("2020123003"), state.participants[2]?.key)
})

test("the same name with different numbers is two tickets", () => {
  const { state } = mergeParticipants(emptyState(), [
    { name: "Ali Veli", detail: "", studentId: "2020123111" },
    { name: "Ali Veli", detail: "", studentId: "2020123222" },
  ])
  assert.equal(state.participants.length, 2)
})

test("a row without a student number is skipped", () => {
  const { state, result } = mergeParticipants(emptyState(), [{ name: "Ali Veli", detail: "", studentId: "" }])
  assert.equal(state.participants.length, 0)
  assert.equal(result.skipped, 1)
})

test("a confirmed winner cannot be drawn again", () => {
  let state = mergeParticipants(emptyState(), rows).state
  const prize: Prize = { id: "p1", name: "Birincilik", slots: 1 }
  state = { ...state, prizes: [prize] }
  const winner = state.participants[0]
  assert.ok(winner)
  state = confirmWinner(state, winner, prize, "2026-12-04T09:00:00.000Z")
  state = confirmWinner(state, winner, prize, "2026-12-04T09:01:00.000Z")
  const pool = eligible(state)
  assert.equal(pool.some((person) => person.key === winner.key), false)
  assert.equal(pool.length, 2)
  assert.equal(state.winners.length, 1)
  assert.equal(activePrize(state), null)
})

test("the next session does not put a previous winner back in the pool", () => {
  const first = [
    { name: "Ayşe Yılmaz", detail: "", studentId: "2020123001" },
    { name: "Mehmet Kaya", detail: "", studentId: "2020123002" },
  ]
  const second = [
    { name: "Ayşe Yılmaz", detail: "", studentId: "2020123001" },
    { name: "İrem Çetin", detail: "", studentId: "2020123003" },
  ]
  let state = loadSession(emptyState(), 1, "1. oturum · Katılım", first).state
  const prize: Prize = { id: "p1", name: "Ödül", slots: 1 }
  state = { ...state, prizes: [prize] }
  const winner = state.participants[0]
  assert.ok(winner)
  state = confirmWinner(state, winner, prize)
  state = loadSession(state, 2, "2. oturum · Danone", second).state
  assert.equal(state.session, 2)
  assert.equal(state.participants.length, 2)
  assert.equal(state.participants.some((person) => person.key === winner.key), true)
  assert.equal(eligible(state).some((person) => person.key === winner.key), false)
  assert.equal(eligible(state).length, 1)
  assert.equal(state.rosters.find((roster) => roster.index === 1)?.participants.length, 2)
  state = selectSession(state, 1)
  assert.equal(state.session, 1)
  assert.equal(state.participants.length, 2)
  assert.equal(eligible(state).some((person) => person.key === winner.key), false)
})

test("nextSession opens an empty roster without restoring winners", () => {
  let state = mergeParticipants(emptyState(), rows).state
  const prize: Prize = { id: "p1", name: "Ödül", slots: 1 }
  const winner = state.participants[0]
  assert.ok(winner)
  state = confirmWinner(state, winner, prize)
  state = nextSession(state)
  assert.equal(state.session, 2)
  assert.equal(state.participants.length, 0)
  assert.equal(state.winners.length, 1)
})

test("drawing the whole pool gives each student number one win", () => {
  let state = mergeParticipants(emptyState(), rows).state
  const prize: Prize = { id: "all", name: "Ödül", slots: 10 }
  state = { ...state, prizes: [prize] }
  const seen = new Set<string>()
  while (eligible(state).length > 0) {
    const person = pickOne(eligible(state), () => 0)
    assert.ok(person)
    assert.equal(seen.has(person.key), false)
    seen.add(person.key)
    state = confirmWinner(state, person, prize, "2026-12-04T09:00:00.000Z")
  }
  assert.equal(seen.size, 3)
  assert.equal(eligible(state).length, 0)
})

test("undo puts the last winner back in the pool", () => {
  let state = mergeParticipants(emptyState(), rows).state
  const prize: Prize = { id: "p", name: "Ödül", slots: 1 }
  const winner = state.participants[1]
  assert.ok(winner)
  state = confirmWinner(state, winner, prize)
  state = undoLastWinner(state)
  assert.equal(eligible(state).length, 3)
})

test("a removed number does not return on the next import", () => {
  let state = mergeParticipants(emptyState(), [
    { name: "Ali Veli", detail: "", studentId: "2020123999" },
  ]).state
  const id = state.participants[0]?.id
  assert.ok(id)
  state = removeParticipant(state, id)
  const again = mergeParticipants(state, [{ name: "Ali Veli", detail: "", studentId: "2020123999" }])
  assert.equal(again.state.participants.length, 0)
  assert.equal(again.result.merged, 1)
})

test("a new prize opens after the named prizes are filled", () => {
  let state = mergeParticipants(emptyState(), rows).state
  state = {
    ...state,
    prizes: [{ id: "a", name: "Birincilik", slots: 1 }],
  }
  const winner = state.participants[0]
  assert.ok(winner)
  state = confirmWinner(state, winner, state.prizes[0]!)
  const next = ensurePrize(state)
  assert.equal(next.prize.name, "Ek ödül 1")
  assert.equal(next.state.prizes.length, 2)
})

test("fairIndex stays inside the pool", () => {
  for (let length = 1; length <= 40; length++) {
    for (let i = 0; i < 10; i++) {
      const index = fairIndex(length, () => Math.floor(Math.random() * 0x100000000))
      assert.ok(index >= 0 && index < length)
    }
  }
})

test("fairIndex rejects a value outside the unbiased range", () => {
  const values = [0xffffffff, 0]
  let cursor = 0
  const index = fairIndex(3, () => values[cursor++] ?? 0)
  assert.equal(index, 0)
})

test("the reel always lands on the selected person", () => {
  const reel = buildReel(["Ali", "Ayşe", "Can"], "Ayşe", 12)
  assert.equal(reel.at(-1), "Ayşe")
  assert.equal(reel.length, 12)
  let previous = 0
  for (let i = 0; i < reel.length; i++) {
    const delay = frameDelay(i, reel.length)
    assert.ok(delay >= previous)
    previous = delay
  }
})

test("repeat winners stay in the pool and can be confirmed again", () => {
  let state = mergeParticipants(emptyState(), rows).state
  const prize: Prize = { id: "p1", name: "Ödül", slots: 1 }
  const extra: Prize = { id: "p2", name: "İkinci", slots: 1 }
  state = { ...state, prizes: [prize, extra], repeatWinners: true }
  const winner = state.participants[0]
  assert.ok(winner)
  state = confirmWinner(state, winner, prize)
  assert.equal(eligible(state).length, 3)
  assert.equal(eligible(state).some((person) => person.key === winner.key), true)
  state = confirmWinner(state, winner, extra)
  assert.equal(state.winners.length, 2)
  assert.equal(state.winners.every((item) => item.key === winner.key), true)
})

test("manual add rejects a number who already won", () => {
  let state = mergeParticipants(emptyState(), [
    { name: "Nazlı Korkmaz", detail: "", studentId: "2020123555" },
  ]).state
  const person = state.participants[0]
  assert.ok(person)
  state = confirmWinner(state, person, { id: "p", name: "Ödül", slots: 1 })
  const added = addParticipant(state, "nazlı korkmaz", "2020123555")
  assert.equal(added.error, "Bu numara zaten çıktı.")
  assert.equal(added.state.participants.length, 1)
})
