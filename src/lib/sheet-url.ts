export type SheetTarget = {
  kind: "file" | "published"
  id: string
  gid: string | null
}

const FILE_ID = /^[a-zA-Z0-9-_]{20,}$/

export function parseSheetTarget(input: string): SheetTarget | { error: string } {
  const trimmed = input.trim()
  if (!trimmed) return { error: "E-Tablo bağlantısını yapıştır." }
  if (trimmed.length > 2000) return { error: "Bağlantı çok uzun." }
  const found = trimmed.match(/https:\/\/docs\.google\.com\/spreadsheets\/\S+/)
  const raw = found?.[0] ?? trimmed
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return { error: "Bu bir bağlantı değil." }
  }
  if (url.protocol !== "https:" || url.hostname !== "docs.google.com") {
    return { error: "Yalnızca docs.google.com üzerindeki bir E-Tablo kabul edilir." }
  }
  const published = url.pathname.match(/^\/spreadsheets\/d\/e\/([a-zA-Z0-9-_]+)(?:\/|$)/)
  const file = url.pathname.match(/^\/spreadsheets\/d\/([a-zA-Z0-9-_]+)(?:\/|$)/)
  const id = published?.[1] ?? file?.[1]
  if (!id || !FILE_ID.test(id)) {
    return { error: "Bağlantıda E-Tablo kimliği yok. Tablonun adres çubuğundaki bağlantıyı yapıştır." }
  }
  const gid = readGid(url)
  if (published) return { kind: "published", id, gid }
  return { kind: "file", id, gid }
}

export function sheetFetchUrls(target: SheetTarget): string[] {
  if (target.kind === "published") return [pubUrl(`/spreadsheets/d/e/${target.id}/pub`, target.gid)]
  return [
    exportUrl(target.id, target.gid),
    pubUrl(`/spreadsheets/d/${target.id}/pub`, target.gid),
  ]
}

function exportUrl(id: string, gid: string | null): string {
  const url = new URL(`https://docs.google.com/spreadsheets/d/${id}/export`)
  url.searchParams.set("format", "csv")
  if (gid) url.searchParams.set("gid", gid)
  return url.toString()
}

function pubUrl(pathname: string, gid: string | null): string {
  const url = new URL(`https://docs.google.com${pathname}`)
  url.searchParams.set("output", "csv")
  url.searchParams.set("single", "true")
  if (gid) url.searchParams.set("gid", gid)
  return url.toString()
}

function readGid(url: URL): string | null {
  const fromQuery = url.searchParams.get("gid")
  if (fromQuery && /^\d+$/.test(fromQuery)) return fromQuery
  const fromHash = url.hash.match(/gid=(\d+)/)
  return fromHash?.[1] ?? null
}

export function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value.trim())
    return url.protocol === "https:" && value.trim().length <= 2000
  } catch {
    return false
  }
}
