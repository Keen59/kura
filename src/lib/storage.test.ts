import assert from "node:assert/strict"
import test from "node:test"
import { parseSnapshot } from "./storage"

test("legacy snapshots without rosters land in the current session", () => {
  const state = parseSnapshot(
    JSON.stringify({
      session: 1,
      participants: [{ id: "a", name: "Ayşe Yılmaz", detail: "", studentId: "2020123001", key: "2020123001" }],
      prizes: [],
      winners: [],
    }),
  )
  assert.equal(state.rosters.length, 6)
  assert.equal(state.rosters[0]?.participants.length, 1)
  assert.equal(state.participants[0]?.name, "Ayşe Yılmaz")
  assert.equal(state.repeatWinners, false)
})
