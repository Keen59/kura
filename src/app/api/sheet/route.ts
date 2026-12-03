import { parseSheetTarget, sheetFetchUrls } from "@/lib/sheet-url"

export const maxDuration = 15

const MAX_BYTES = 1_500_000
const hits = new Map<string, { count: number; reset: number }>()

class SheetError extends Error {}

export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: "Bağlantı okunamadı." }, { status: 400 })
  }
  const raw =
    body && typeof body === "object" && "url" in body && typeof body.url === "string" ? body.url : ""
  const target = parseSheetTarget(raw)
  if ("error" in target) return Response.json({ error: target.error }, { status: 400 })
  if (!allow(target.id)) {
    return Response.json(
      { error: "Bu tabloya çok sık bakıldı. Bir dakika sonra yeniden dene, ya da CSV yükle." },
      { status: 429 },
    )
  }

  const urls = sheetFetchUrls(target)
  let last = "Tablo alınamadı. CSV yüklemek daha garantili."
  for (const url of urls) {
    try {
      const text = await pull(url)
      return Response.json({ text })
    } catch (error) {
      if (error instanceof SheetError) last = error.message
      else last = "Google yanıt vermedi. CSV yüklemek daha garantili."
    }
  }
  return Response.json({ error: last }, { status: 502 })
}

function allow(id: string): boolean {
  const now = Date.now()
  const current = hits.get(id)
  if (!current || current.reset < now) {
    hits.set(id, { count: 1, reset: now + 60_000 })
    return true
  }
  if (current.count >= 30) return false
  current.count += 1
  return true
}

async function pull(url: string): Promise<string> {
  assertGoogle(url)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)
  try {
    const response = await fetch(url, {
      redirect: "manual",
      signal: controller.signal,
      cache: "no-store",
      headers: { accept: "text/csv,text/plain,*/*" },
    })
    if (response.status >= 300 && response.status < 400) {
      throw new SheetError(shareMessage())
    }
    if (!response.ok) throw new SheetError(shareMessage())
    const text = await readLimited(response, MAX_BYTES)
    if (/^\s*</.test(text) || /<!doctype html/i.test(text.slice(0, 300))) {
      throw new SheetError(shareMessage())
    }
    return text
  } finally {
    clearTimeout(timer)
  }
}

function shareMessage(): string {
  return "Tablo açılmadı. Paylaşımda “bağlantıya sahip olan herkes görüntüleyici” olmalı. Olmazsa Form yanıtlarından CSV indirip yükle."
}

function assertGoogle(url: string): void {
  const parsed = new URL(url)
  if (parsed.protocol !== "https:" || parsed.hostname !== "docs.google.com") {
    throw new SheetError("Yalnızca Google E-Tablo okunur.")
  }
  if (!/^\/spreadsheets\/d\/(?:e\/)?[a-zA-Z0-9-_]+\/(?:export|pub)$/.test(parsed.pathname)) {
    throw new SheetError("Yalnızca Google E-Tablo okunur.")
  }
}

async function readLimited(response: Response, max: number): Promise<string> {
  const reader = response.body?.getReader()
  if (!reader) return ""
  const decoder = new TextDecoder()
  let text = ""
  let total = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > max) {
      await reader.cancel()
      throw new SheetError("Tablo çok büyük. CSV'yi indirip yükle.")
    }
    text += decoder.decode(value, { stream: true })
  }
  text += decoder.decode()
  return text
}
