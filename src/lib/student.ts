export function displayStudentId(value: string): string {
  return value.normalize("NFKC").replace(/\u00a0/g, " ").replace(/\s+/g, "").trim()
}

export function normalizeStudentId(value: string): string {
  return displayStudentId(value).replace(/[-_.]/g, "").toLocaleUpperCase("tr")
}

export function looksLikeStudentId(value: string): boolean {
  const key = normalizeStudentId(value)
  if (key.length < 5 || key.length > 16) return false
  const digits = key.replace(/\D/g, "")
  return digits.length >= 5
}

export function extractStudentId(text: string): { studentId: string; rest: string } {
  const source = text.normalize("NFKC").trim()
  const match = source.match(/(?:öğrenci|ogrenci|okul|student)?\s*(?:no|numara(?:sı|si)?|id|number)?\s*[:#]?\s*([A-Za-z]?\d[\d-]{4,15})/i)
  if (match?.[1] && looksLikeStudentId(match[1])) {
    const rest = displayNameish(source.replace(match[0], " "))
    return { studentId: displayStudentId(match[1]), rest }
  }
  const tokens = source.split(/[\s,;|/]+/).filter(Boolean)
  const fromEnd = [...tokens].reverse().find((token) => looksLikeStudentId(token))
  if (fromEnd) {
    const rest = displayNameish(tokens.filter((token) => token !== fromEnd).join(" "))
    return { studentId: displayStudentId(fromEnd), rest }
  }
  return { studentId: "", rest: displayNameish(source) }
}

function displayNameish(value: string): string {
  return value.replace(/[\s,;|–—-]+/g, " ").trim()
}
