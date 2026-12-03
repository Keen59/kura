import assert from "node:assert/strict"
import test from "node:test"
import { extractPeople, parseCsv } from "./csv"

test("parses a Google Form export and keeps one row per student number", () => {
  const csv = [
    "Zaman damgası,Adınız Soyadınız,Öğrenci Numaranız,E-posta Adresiniz",
    "2026/12/04 10:00:00,Ayşe Yılmaz,2020123001,ayse@example.com",
    "2026/12/04 10:01:00,Mehmet Kaya,2020123002,mehmet@example.com",
    '"2026/12/04 10:02:00","Yılmaz, Ali",2020123003,ali@example.com',
  ].join("\n")
  const people = extractPeople(parseCsv(csv))
  assert.deepEqual(
    people.map((person) => person.name),
    ["Ayşe Yılmaz", "Mehmet Kaya", "Yılmaz, Ali"],
  )
  assert.equal(people[0]?.detail, "ayse@example.com")
  assert.equal(people[0]?.studentId, "2020123001")
})

test("parses semicolon exports and joins ad plus soyad", () => {
  const csv = ["Zaman damgası;Ad;Soyad;Öğrenci No;E-posta", "4.12.2026;İrem;Çetin;2020123777;irem@example.com"].join(
    "\n",
  )
  const people = extractPeople(parseCsv(csv))
  assert.equal(people.length, 1)
  assert.equal(people[0]?.name, "İrem Çetin")
  assert.equal(people[0]?.detail, "irem@example.com")
  assert.equal(people[0]?.studentId, "2020123777")
})

test("skips a row that has a name but no student number", () => {
  const csv = ["Adınız Soyadınız,Öğrenci Numaranız", "Deniz Aksoy,20260001", "Ece Koç,"].join("\n")
  const people = extractPeople(parseCsv(csv))
  assert.deepEqual(
    people.map((person) => person.name),
    ["Deniz Aksoy"],
  )
})

test("reads a headerless name and number list", () => {
  const people = extractPeople(parseCsv("Deniz Aksoy,20260001\nEce Koç,20260002\n"))
  assert.deepEqual(
    people.map((person) => [person.name, person.studentId]),
    [
      ["Deniz Aksoy", "20260001"],
      ["Ece Koç", "20260002"],
    ],
  )
})

test("reads Ad-Soyad and trailing spaces on the student-number header", () => {
  const csv = [
    "Zaman damgası,Ad-Soyad,Öğrenci Numarası ,E-posta adresi",
    "2026/12/01 12:24:00,Ayşe Yılmaz,2020123001,ayse@example.com",
    "2026/12/01 12:24:30,Mehmet Kaya,2020123002,mehmet@example.com",
  ].join("\n")
  const people = extractPeople(parseCsv(csv))
  assert.deepEqual(
    people.map((person) => [person.name, person.studentId]),
    [
      ["Ayşe Yılmaz", "2020123001"],
      ["Mehmet Kaya", "2020123002"],
    ],
  )
})

test("keeps quoted commas inside a single field", () => {
  const rows = parseCsv('isim\n"Koç, Ece"\n')
  assert.equal(rows[1]?.[0], "Koç, Ece")
})
