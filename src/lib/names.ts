export function displayName(name: string): string {
  return name.normalize("NFKC").replace(/\u00a0/g, " ").trim().replace(/\s+/g, " ")
}

export function normalizeName(name: string): string {
  return displayName(name).toLocaleLowerCase("tr")
}

export function createId(): string {
  return crypto.randomUUID()
}

export function formatIstanbul(iso: string, withDate = false): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: "Europe/Istanbul",
    hour: "2-digit",
    minute: "2-digit",
    ...(withDate ? { day: "numeric", month: "short" } : {}),
  }).format(date)
}
