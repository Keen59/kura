import { displayName } from "./names"
import { displayStudentId, looksLikeStudentId } from "./student"
import type { PersonRow } from "./types"

export function parseCsv(text: string): string[][] {
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  const delimiter = detectDelimiter(source)
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let quoted = false

  for (let i = 0; i < source.length; i++) {
    const char = source[i]
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          cell += '"'
          i++
        } else {
          quoted = false
        }
      } else {
        cell += char
      }
      continue
    }
    if (char === '"') {
      quoted = true
      continue
    }
    if (char === delimiter) {
      row.push(cell.trim())
      cell = ""
      continue
    }
    if (char === "\n" || char === "\r") {
      if (char === "\r" && source[i + 1] === "\n") i++
      row.push(cell.trim())
      if (row.some((value) => value.length > 0)) rows.push(row)
      row = []
      cell = ""
      continue
    }
    cell += char
  }

  row.push(cell.trim())
  if (row.some((value) => value.length > 0)) rows.push(row)
  return rows
}

function detectDelimiter(text: string): "," | ";" {
  const line = text.split(/\r?\n/, 1)[0] ?? ""
  const commas = countDelimiter(line, ",")
  const semis = countDelimiter(line, ";")
  return semis > commas ? ";" : ","
}

function countDelimiter(line: string, delimiter: string): number {
  let count = 0
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const char = line[i]
    if (char === '"') {
      if (quoted && line[i + 1] === '"') i++
      else quoted = !quoted
      continue
    }
    if (!quoted && char === delimiter) count++
  }
  return count
}

export function extractPeople(rows: string[][]): PersonRow[] {
  if (rows.length === 0) return []
  const header = rows[0].map((cell) => cell.trim())
  const hasHeader = rowLooksLikeHeader(header)
  const body = hasHeader ? rows.slice(1) : rows
  const nameIndex = hasHeader ? findNameColumn(header) : findLikelyNameColumn(body)
  const lastIndex = hasHeader ? header.findIndex((cell) => isLastName(cell)) : -1
  const emailIndex = hasHeader ? header.findIndex((cell) => isEmail(cell)) : -1
  const studentIndex = hasHeader ? findStudentColumn(header) : findLikelyStudentColumn(body, nameIndex)
  const combineLast = lastIndex >= 0 && lastIndex !== nameIndex && !isFullName(header[nameIndex] ?? "")

  const people: PersonRow[] = []
  for (const row of body) {
    const first = row[nameIndex] ?? ""
    const last = combineLast ? (row[lastIndex] ?? "") : ""
    const name = displayName(combineLast ? `${first} ${last}` : first)
    if (!name || !looksLikeName(name)) continue
    const rawId = studentIndex >= 0 ? (row[studentIndex] ?? "") : ""
    const studentId = displayStudentId(rawId)
    if (!looksLikeStudentId(studentId)) continue
    const detail = emailIndex >= 0 ? (row[emailIndex] ?? "").trim() : ""
    people.push({ name, detail, studentId })
  }
  return people
}

function findNameColumn(header: string[]): number {
  const full = header.findIndex((cell) => isFullName(cell))
  if (full >= 0) return full
  const first = header.findIndex((cell) => isFirstName(cell))
  if (first >= 0) return first
  const loose = header.findIndex((cell) => isNameHeader(cell))
  if (loose >= 0) return loose
  return 0
}

function findLikelyNameColumn(rows: string[][]): number {
  const width = rows.reduce((max, row) => Math.max(max, row.length), 0)
  let best = 0
  let bestScore = -1
  for (let column = 0; column < width; column++) {
    let score = 0
    for (const row of rows) {
      if (looksLikeName(row[column] ?? "")) score++
    }
    if (score > bestScore) {
      best = column
      bestScore = score
    }
  }
  return best
}

function rowLooksLikeHeader(row: string[]): boolean {
  return row.some((cell) =>
    /zaman|timestamp|e-?posta|e-?mail|email|soyad|ad[ıi]|isim|^name$|telefon|phone|öğrenci|ogrenci|student/i.test(
      cell,
    ),
  )
}

function findStudentColumn(header: string[]): number {
  const labeled = header.findIndex((cell) => isStudentHeader(cell))
  if (labeled >= 0) return labeled
  return -1
}

function findLikelyStudentColumn(rows: string[][], nameIndex: number): number {
  const width = rows.reduce((max, row) => Math.max(max, row.length), 0)
  let best = -1
  let bestScore = 0
  for (let column = 0; column < width; column++) {
    if (column === nameIndex) continue
    let score = 0
    for (const row of rows) {
      if (looksLikeStudentId(row[column] ?? "")) score++
    }
    if (score > bestScore) {
      best = column
      bestScore = score
    }
  }
  return bestScore > 0 ? best : -1
}

function isStudentHeader(value: string): boolean {
  return /öğrenci|ogrenci|okul\s*(no|numara)|student\s*(id|no|number)/i.test(value.trim())
}

function isFullName(value: string): boolean {
  return /ad[ıi]n[ıi]z\s*(ve\s*)?soyad|ad[-–—\s]*soyad|isim\s*soyisim|full\s*name|kat[ıi]l[ıi]mc[ıi]/i.test(
    value.trim(),
  )
}

function isFirstName(value: string): boolean {
  return /^(ad|ad[ıi]|ad[ıi]n[ıi]z|isim|first\s*name)$/i.test(value.trim())
}

function isLastName(value: string): boolean {
  return /^(soyad|soyad[ıi]|soyad[ıi]n[ıi]z|last\s*name|surname)$/i.test(value.trim())
}

function isNameHeader(value: string): boolean {
  return isFullName(value) || isFirstName(value) || /^name$/i.test(value.trim())
}

function isEmail(value: string): boolean {
  return /e-?posta|e-?mail|email|^mail$/i.test(value.trim())
}

function looksLikeName(value: string): boolean {
  const text = value.trim()
  if (!text || text.length > 80) return false
  if (text.includes("@")) return false
  if (/^\d{1,2}[./]\d{1,2}[./]\d{2,4}/.test(text)) return false
  if (/^\d{4}[-/]\d{2}/.test(text)) return false
  if (!/[a-zA-ZğüşıöçĞÜŞİÖÇ]/.test(text)) return false
  if (rowLooksLikeHeader([text]) && text.split(/\s+/).length < 3 && /zaman|e-?posta|email|telefon/i.test(text)) {
    return false
  }
  return true
}
