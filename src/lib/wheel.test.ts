import assert from "node:assert/strict"
import test from "node:test"
import {
  buildSlices,
  forwardTarget,
  landingRemainder,
  sliceAtPointer,
  slicePath,
} from "./wheel"

test("an empty list still draws a wheel", () => {
  assert.ok(buildSlices([]).length >= 6)
})

test("a single name fills the wheel", () => {
  const slices = buildSlices(["Ayşe Yılmaz"])
  assert.equal(slices.length, 8)
  assert.ok(slices.every((name) => name === "Ayşe Yılmaz"))
})

test("a long list keeps every name on the wheel", () => {
  const names = Array.from({ length: 40 }, (_, i) => `Kişi ${i + 1}`)
  const slices = buildSlices(names)
  assert.equal(slices.length, 40)
  assert.ok(slices.includes("Kişi 7"))
  assert.deepEqual(slices, names)
})

test("two people with the same name keep two slices", () => {
  const slices = buildSlices(["Ali Veli", "Ayşe", "Ali Veli"])
  assert.equal(slices.length, 3)
  assert.equal(slices[0], "Ali Veli")
  assert.equal(slices[2], "Ali Veli")
})

test("the pointer math lands on the chosen slice", () => {
  for (const count of [2, 3, 8, 12, 18]) {
    for (let index = 0; index < count; index++) {
      const remainder = landingRemainder(index, count, 0)
      const rotation = forwardTarget(40, remainder, 6)
      assert.equal(sliceAtPointer(rotation, count), index)
      assert.ok(rotation - 40 >= 6 * 360)
    }
  }
})

test("slice paths stay on the circle", () => {
  const path = slicePath(100, 100, 30, 90, -120, -60)
  assert.match(path, /^M /)
  assert.match(path, /Z$/)
})
