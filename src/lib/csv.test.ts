import assert from "node:assert/strict"
import test from "node:test"
import { extractPeople, parseCsv } from "./csv"

test("parses a Google Form export and keeps one row per name", () => {
  const csv = [
    "Zaman damgası,Adınız Soyadınız,E-posta Adresiniz",
    "2026/12/04 10:00:00,Ayşe Yılmaz,ayse@example.com",
    "2026/12/04 10:01:00,Mehmet Kaya,mehmet@example.com",
    '"2026/12/04 10:02:00","Yılmaz, Ali",ali@example.com',
  ].join("\n")
  const people = extractPeople(parseCsv(csv))
  assert.deepEqual(
    people.map((person) => person.name),
    ["Ayşe Yılmaz", "Mehmet Kaya", "Yılmaz, Ali"],
  )
  assert.equal(people[0]?.detail, "ayse@example.com")
})

test("parses semicolon exports and joins ad plus soyad", () => {
  const csv = ["Zaman damgası;Ad;Soyad;E-posta", "4.12.2026;İrem;Çetin;irem@example.com"].join("\n")
  const people = extractPeople(parseCsv(csv))
  assert.equal(people.length, 1)
  assert.equal(people[0]?.name, "İrem Çetin")
  assert.equal(people[0]?.detail, "irem@example.com")
})

test("reads a headerless name list", () => {
  const people = extractPeople(parseCsv("Deniz Aksoy\nEce Koç\n"))
  assert.deepEqual(
    people.map((person) => person.name),
    ["Deniz Aksoy", "Ece Koç"],
  )
})

test("keeps quoted commas inside a single field", () => {
  const rows = parseCsv('isim\n"Koç, Ece"\n')
  assert.equal(rows[1]?.[0], "Koç, Ece")
})
