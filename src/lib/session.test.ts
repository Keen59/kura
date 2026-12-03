import assert from "node:assert/strict"
import test from "node:test"
import { SESSION_COUNT, clampSession, sessionFromFilename } from "./session"

test("filename TRETEK 1. OTURUM KATILIM maps to session 1", () => {
  assert.deepEqual(sessionFromFilename("TRETEK 1. OTURUM KATILIM.csv"), {
    index: 1,
    label: "1. oturum · KATILIM",
  })
})

test("filename TRETEK 2. OTURUM DANONE maps to session 2", () => {
  assert.deepEqual(sessionFromFilename("TRETEK 2. OTURUM DANONE.csv"), {
    index: 2,
    label: "2. oturum · DANONE",
  })
})

test("strips an upload suffix and underscores", () => {
  assert.deepEqual(sessionFromFilename("TRETEK_1._OTURUM_KATILIM_ad6f.csv"), {
    index: 1,
    label: "1. oturum · KATILIM",
  })
})

test("session numbers stay inside the six slots", () => {
  assert.equal(clampSession(0), 1)
  assert.equal(clampSession(7), SESSION_COUNT)
  assert.equal(sessionFromFilename("TRETEK 9. OTURUM.csv").index, SESSION_COUNT)
})
