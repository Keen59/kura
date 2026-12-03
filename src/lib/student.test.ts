import assert from "node:assert/strict"
import test from "node:test"
import { extractStudentId, looksLikeStudentId, normalizeStudentId } from "./student"

test("normalizes dashes and spaces in a student number", () => {
  assert.equal(normalizeStudentId("2020 123-001"), normalizeStudentId("2020123001"))
  assert.equal(looksLikeStudentId("2020123001"), true)
  assert.equal(looksLikeStudentId("abc"), false)
})

test("pulls a trailing student number off a pasted line", () => {
  const parsed = extractStudentId("Ayşe Yılmaz, 2020123456")
  assert.equal(parsed.studentId, "2020123456")
  assert.equal(parsed.rest, "Ayşe Yılmaz")
})

test("pulls a leading student number off a pasted line", () => {
  const parsed = extractStudentId("2020123456 Mehmet Kaya")
  assert.equal(parsed.studentId, "2020123456")
  assert.equal(parsed.rest, "Mehmet Kaya")
})
