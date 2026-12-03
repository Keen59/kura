import assert from "node:assert/strict"
import test from "node:test"
import { parseSheetTarget, sheetFetchUrls } from "./sheet-url"

const ID = "1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms"

test("builds a fixed Google export URL and keeps the gid", () => {
  const target = parseSheetTarget(
    `https://docs.google.com/spreadsheets/d/${ID}/edit?usp=sharing#gid=42`,
  )
  assert.ok(!("error" in target))
  if ("error" in target) return
  assert.equal(target.kind, "file")
  assert.equal(target.gid, "42")
  const urls = sheetFetchUrls(target)
  assert.equal(urls[0], `https://docs.google.com/spreadsheets/d/${ID}/export?format=csv&gid=42`)
  assert.ok(urls.every((url) => new URL(url).hostname === "docs.google.com"))
})

test("accepts a published sheet", () => {
  const id = "2PACX-1vAbcdefghijklmnop_qrstuvwxyz012345"
  const target = parseSheetTarget(
    `Bakınız https://docs.google.com/spreadsheets/d/e/${id}/pubhtml?gid=0`,
  )
  assert.ok(!("error" in target))
  if ("error" in target) return
  assert.equal(target.kind, "published")
  assert.equal(
    sheetFetchUrls(target)[0],
    `https://docs.google.com/spreadsheets/d/e/${id}/pub?output=csv&single=true&gid=0`,
  )
})

test("rejects hosts other than docs.google.com", () => {
  for (const input of [
    "https://evil.com/spreadsheets/d/" + ID,
    "https://docs.google.com.evil.com/spreadsheets/d/" + ID,
    "http://docs.google.com/spreadsheets/d/" + ID,
    "javascript:alert(1)",
    "https://docs.google.com/spreadsheets/d/short/edit",
  ]) {
    const target = parseSheetTarget(input)
    assert.ok("error" in target, input)
  }
})
