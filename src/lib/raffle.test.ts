import assert from "node:assert/strict"
import test from "node:test"
import { normalizeName } from "./names"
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
  mergeParticipants,
  pickOne,
  removeParticipant,
  undoLastWinner,
} from "./raffle"
import type { PersonRow, Prize } from "./types"

const rows: PersonRow[] = [
  { name: "Ayşe Yılmaz", detail: "ayse@example.com" },
  { name: "ayşe   yılmaz", detail: "ayse@example.com" },
  { name: "Mehmet Kaya", detail: "" },
  { name: "İrem Çetin", detail: "irem@example.com" },
]

test("the same name is one ticket, whatever the casing", () => {
  const { state, result } = mergeParticipants(emptyState(), rows)
  assert.equal(state.participants.length, 3)
  assert.equal(result.added, 3)
  assert.equal(result.merged, 1)
  assert.equal(normalizeName("İREM ÇETİN"), state.participants[2]?.key)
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

test("drawing the whole pool gives each person one win", () => {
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

test("a removed name does not return on the next import", () => {
  let state = mergeParticipants(emptyState(), [{ name: "Ali Veli", detail: "" }]).state
  const id = state.participants[0]?.id
  assert.ok(id)
  state = removeParticipant(state, id)
  const again = mergeParticipants(state, [{ name: "Ali Veli", detail: "" }])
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

test("manual add rejects a person who already won", () => {
  let state = mergeParticipants(emptyState(), [{ name: "Nazlı Korkmaz", detail: "" }]).state
  const person = state.participants[0]
  assert.ok(person)
  state = confirmWinner(state, person, { id: "p", name: "Ödül", slots: 1 })
  const added = addParticipant(state, "nazlı korkmaz")
  assert.equal(added.error, "Bu isim zaten kazandı.")
  assert.equal(added.state.participants.length, 1)
})
