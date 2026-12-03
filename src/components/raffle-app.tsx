"use client"

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import {
  ChevronDown,
  ChevronUp,
  Download,
  Maximize2,
  Plus,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { StageView, type StagePhase } from "@/components/stage-view"
import { Starfield } from "@/components/starfield"
import { extractPeople, parseCsv } from "@/lib/csv"
import { parseSheetTarget } from "@/lib/sheet-url"
import { displayName, formatIstanbul } from "@/lib/names"
import { SESSION_COUNT, sessionFromFilename } from "@/lib/session"
import { extractStudentId } from "@/lib/student"
import {
  activePrize,
  addParticipant,
  addPrize,
  confirmWinner,
  eligible,
  emptyState,
  ensurePrize,
  loadSession,
  nextSession,
  openSessionDraws,
  mergeParticipants,
  paddedRosters,
  selectSession,
  sessionWinners,
  movePrize,
  pickOne,
  removeParticipant,
  removePrize,
  renameParticipant,
  undoLastWinner,
  updatePrize,
  withSampleList,
  winnersCsv,
} from "@/lib/raffle"
import { playFanfare } from "@/lib/sound"
import { buildSlices } from "@/lib/wheel"
import {
  getServerStateSnapshot,
  getStateSnapshot,
  parseSnapshot,
  subscribeState,
  writeState,
} from "@/lib/storage"
import type { ImportResult, PersonRow, RaffleState } from "@/lib/types"

type DialogState =
  | null
  | "paste"
  | "reset-winners"
  | "reset-all"
  | "next-session"
  | "sample"
  | { type: "drop-prize"; id: string }

function subscribeClient() {
  return () => {}
}

export function RaffleApp() {
  const isClient = useSyncExternalStore(subscribeClient, () => true, () => false)
  const raw = useSyncExternalStore(subscribeState, getStateSnapshot, getServerStateSnapshot)
  const state = useMemo(() => parseSnapshot(raw), [raw])
  const [phase, setPhase] = useState<StagePhase>({ kind: "idle" })
  const [skipped, setSkipped] = useState<Set<string>>(new Set())
  const [presentation, setPresentation] = useState(false)
  const [dialog, setDialog] = useState<DialogState>(null)
  const [query, setQuery] = useState("")
  const [draftName, setDraftName] = useState("")
  const [draftStudent, setDraftStudent] = useState("")
  const [paste, setPaste] = useState("")
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingName, setEditingName] = useState("")
  const [sheetError, setSheetError] = useState("")
  const [syncing, setSyncing] = useState(false)
  const [lastSync, setLastSync] = useState<{ at: string; added: number } | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const stateRef = useRef(state)
  const phaseRef = useRef(phase)
  const skippedRef = useRef(skipped)
  const dialogRef = useRef(dialog)
  const busy = useRef(false)
  const inflight = useRef(false)
  const timers = useRef<number[]>([])
  const dragDepth = useRef(0)
  const fileRef = useRef<HTMLInputElement>(null)

  const commit = useCallback((next: RaffleState) => {
    stateRef.current = next
    writeState(next)
  }, [])

  useEffect(() => {
    stateRef.current = state
    phaseRef.current = phase
    skippedRef.current = skipped
    dialogRef.current = dialog
  }, [state, phase, skipped, dialog])

  const clearTimers = useCallback(() => {
    timers.current.forEach((id) => window.clearTimeout(id))
    timers.current = []
  }, [])

  useEffect(() => () => clearTimers(), [clearTimers])

  const applyRows = useCallback(
    (rows: PersonRow[]) => {
      const sampleCleared = stateRef.current.usingSample
      const merged = mergeParticipants(stateRef.current, rows)
      commit(merged.state)
      setSheetError("")
      toast.success(importMessage(merged.result, sampleCleared))
    },
    [commit],
  )

  const loadCsvFile = useCallback(
    async (file: File, fallbackSession: number) => {
      const text = await file.text()
      const people = extractPeople(parseCsv(text))
      if (people.length === 0) {
        toast.error(`${file.name}: isim veya öğrenci numarası yok.`)
        return
      }
      const parsed = sessionFromFilename(file.name)
      const index = parsed.index || fallbackSession
      const loaded = loadSession(stateRef.current, index, parsed.label, people)
      commit(loaded.state)
      setSheetError("")
      const roster = paddedRosters(loaded.state.rosters).find((item) => item.index === index)
      toast.success(`${roster?.label ?? `${index}. oturum`}: ${importMessage(loaded.result, false)}`)
    },
    [commit],
  )

  const onFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = [...files]
      if (list.length === 0) return
      for (const file of list) await loadCsvFile(file, stateRef.current.session)
    },
    [loadCsvFile],
  )

  const syncSheet = useCallback(
    async (manual: boolean) => {
      const url = stateRef.current.sheetUrl.trim()
      if (!url) {
        if (manual) toast.error("Önce E-Tablo bağlantısını yapıştır.")
        return
      }
      if (inflight.current) return
      inflight.current = true
      setSyncing(true)
      try {
        const response = await fetch("/api/sheet", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ url }),
        })
        const contentType = response.headers.get("content-type") ?? ""
        if (response.status === 404 || !contentType.includes("application/json")) {
          const message =
            "Bu sitede E-Tablo canlı alınmaz. Form yanıtlarından CSV indirip yükle."
          setSheetError(message)
          if (manual) toast.error(message)
          return
        }
        const data = (await response.json()) as { text?: string; error?: string }
        if (!response.ok || !data.text) {
          const message = data.error || "Tablo alınamadı."
          setSheetError(message)
          if (manual) toast.error(message)
          return
        }
        const people = extractPeople(parseCsv(data.text))
        if (people.length === 0) {
          const message = "Tabloda isim bulunamadı. Ad soyad sütunu var mı?"
          setSheetError(message)
          if (manual) toast.error(message)
          return
        }
        const sampleCleared = stateRef.current.usingSample
        const merged = mergeParticipants(stateRef.current, people)
        commit(merged.state)
        setSheetError("")
        setLastSync({ at: new Date().toISOString(), added: merged.result.added })
        if (manual || merged.result.added > 0) toast.success(importMessage(merged.result, sampleCleared))
      } catch {
        const message = "Bağlantı kurulamadı. CSV yükle."
        setSheetError(message)
        if (manual) toast.error(message)
      } finally {
        inflight.current = false
        setSyncing(false)
      }
    },
    [commit],
  )

  useEffect(() => {
    if (!isClient || !state.autoSync || "error" in parseSheetTarget(state.sheetUrl)) return
    const first = window.setTimeout(() => void syncSheet(false), 700)
    const interval = window.setInterval(() => {
      if (document.visibilityState === "hidden" || busy.current) return
      void syncSheet(false)
    }, 20000)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(interval)
    }
  }, [isClient, state.autoSync, state.sheetUrl, syncSheet])

  const startDraw = useCallback(
    (skip: Set<string>) => {
      if (busy.current || dialogRef.current) return
      clearTimers()
      const ensured = ensurePrize(stateRef.current)
      commit(ensured.state)
      const nextPool = eligible(ensured.state).filter((person) => !skip.has(person.key))
      if (nextPool.length === 0) {
        toast.message(
          skip.size > 0 ? "Bu ödül için salonda kimse kalmadı." : "Çekilecek kimse kalmadı.",
        )
        return
      }
      const winner = pickOne(nextPool)
      if (!winner) return
      busy.current = true
      const prizeName = ensured.prize.name
      const prizeId = ensured.prize.id
      const roster = ensured.state.participants
      setPhase({
        kind: "spinning",
        winner,
        prizeName,
        prizeId,
        slices: buildSlices(roster.map((person) => person.name)),
      })
    },
    [clearTimers, commit],
  )

  const onSpinEnd = useCallback(() => {
    const current = phaseRef.current
    if (current.kind !== "spinning") return
    setPhase({
      kind: "revealed",
      winner: current.winner,
      prizeName: current.prizeName,
      prizeId: current.prizeId,
      slices: current.slices,
    })
    if (stateRef.current.sound) playFanfare()
    busy.current = false
  }, [])

  const confirmCurrent = useCallback(() => {
    const current = phaseRef.current
    if (current.kind !== "revealed") return
    const prize = stateRef.current.prizes.find((item) => item.id === current.prizeId)
    if (!prize) {
      setPhase({ kind: "idle" })
      return
    }
    commit(confirmWinner(stateRef.current, current.winner, prize))
    const empty = new Set<string>()
    skippedRef.current = empty
    setSkipped(empty)
    setPhase({ kind: "idle" })
  }, [commit])

  const absent = useCallback(() => {
    const current = phaseRef.current
    if (current.kind !== "revealed" || busy.current) return
    const next = new Set(skippedRef.current)
    next.add(current.winner.key)
    skippedRef.current = next
    setSkipped(next)
    setPhase({ kind: "idle" })
    const timer = window.setTimeout(() => startDraw(next), 180)
    timers.current.push(timer)
  }, [startDraw])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || blocksDraw(event.target) || dialogRef.current) return
      if (event.code === "Space") {
        if (phaseRef.current.kind !== "idle") return
        event.preventDefault()
        startDraw(skippedRef.current)
      } else if (event.key === "Enter" && phaseRef.current.kind === "revealed") {
        event.preventDefault()
        confirmCurrent()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [confirmCurrent, startDraw])

  const enterStage = useCallback(() => {
    setPresentation(true)
    void document.documentElement.requestFullscreen?.().catch(() => undefined)
  }, [])

  const exitStage = useCallback(() => {
    setPresentation(false)
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
  }, [])

  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) setPresentation(false)
    }
    document.addEventListener("fullscreenchange", onChange)
    return () => document.removeEventListener("fullscreenchange", onChange)
  }, [])

  if (!isClient) {
    return (
      <div className="stage-bg grid min-h-dvh place-items-center">
        <div className="text-center">
          <p className="font-display text-5xl text-foreground">Kura</p>
          <p className="mt-3 text-xs tracking-[0.28em] text-primary uppercase">Sahne hazırlanıyor</p>
        </div>
      </div>
    )
  }

  const pool = eligible(state).filter((person) => !skipped.has(person.key))
  const prize = activePrize(state)
  const prizeName = prize?.name ?? (state.prizes.length === 0 ? "Ödül" : "Ek ödül")
  const visible = state.participants.filter((person) => {
    const needle = query.trim().toLocaleLowerCase("tr")
    if (!needle) return true
    return (
      person.name.toLocaleLowerCase("tr").includes(needle) ||
      person.studentId.toLocaleLowerCase("tr").includes(needle) ||
      person.detail.toLocaleLowerCase("tr").includes(needle)
    )
  })
  const currentWinners = sessionWinners(state)
  const wonKeys = new Set(state.winners.map((winner) => winner.key))
  const winnerIndex =
    phase.kind === "idle" ? null : state.participants.findIndex((person) => person.id === phase.winner.id)

  return (
    <div
      className="stage-bg relative min-h-dvh lg:h-dvh lg:overflow-hidden"
      onDragEnter={(event) => {
        if (![...event.dataTransfer.items].some((item) => item.kind === "file")) return
        event.preventDefault()
        dragDepth.current += 1
        setDragOver(true)
      }}
      onDragOver={(event) => {
        if ([...event.dataTransfer.items].some((item) => item.kind === "file")) event.preventDefault()
      }}
      onDragLeave={() => {
        dragDepth.current -= 1
        if (dragDepth.current <= 0) {
          dragDepth.current = 0
          setDragOver(false)
        }
      }}
      onDrop={(event) => {
        event.preventDefault()
        dragDepth.current = 0
        setDragOver(false)
        if (event.dataTransfer.files.length > 0) void onFiles(event.dataTransfer.files)
      }}
    >
      <Starfield />
      {!presentation ? (
        <header className="relative z-10 flex flex-wrap items-center justify-end gap-x-3 gap-y-2 border-b border-border px-4 py-3 sm:px-6">
          <Badge variant="secondary">
            {paddedRosters(state.rosters).find((roster) => roster.index === state.session)?.label ??
              `${state.session}. oturum`}
          </Badge>
          <Badge variant="secondary">
            {sessionWinners(state).length}/{Math.max(state.prizes.length, 10)} çekiliş
          </Badge>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={state.sound ? "Sesi kapat" : "Sesi aç"}
            onClick={() => commit({ ...stateRef.current, sound: !stateRef.current.sound })}
          >
            {state.sound ? <Volume2 /> : <VolumeX />}
          </Button>
          <Button type="button" className="h-10 rounded-full px-4" onClick={enterStage}>
            <Maximize2 />
            Sahne
          </Button>
        </header>
      ) : null}

      <div
        className={
          presentation
            ? "relative z-10 h-dvh"
            : "relative z-10 grid lg:h-[calc(100dvh-4.25rem)] lg:min-h-0 lg:grid-cols-[minmax(20rem,25rem)_minmax(0,1fr)]"
        }
      >
        {presentation ? null : (
          <aside className="order-2 space-y-4 px-4 py-4 sm:px-6 lg:order-1 lg:overflow-y-auto">
            <Card>
              <CardHeader>
                <CardTitle>Oturumlar</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm leading-5 text-muted-foreground">
                  Altı CSV, altı oturum. Dosya adındaki numara slota gider: TRETEK 1. OTURUM
                  KATILIM.csv, TRETEK 2. OTURUM DANONE.csv. İsim çarkta durur.
                </p>
                <div className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2">
                  <div className="min-w-0">
                    <Label htmlFor="repeat-winners">Kazananlar tekrar çıksın</Label>
                    <p className="text-xs leading-5 text-muted-foreground">
                      Açıkken çıkan numara sonraki çekilişlerde de seçilebilir.
                    </p>
                  </div>
                  <Switch
                    id="repeat-winners"
                    checked={state.repeatWinners}
                    onCheckedChange={(checked) =>
                      commit({ ...stateRef.current, repeatWinners: checked })
                    }
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {paddedRosters(state.rosters).map((roster) => {
                    const active = roster.index === state.session
                    const extra = roster.label.replace(/^\d+\.\s*oturum(?:\s*·\s*)?/i, "").trim()
                    return (
                      <Button
                        key={roster.index}
                        type="button"
                        variant={active ? "default" : "outline"}
                        aria-pressed={active}
                        className="h-auto min-h-16 w-full flex-col items-start justify-center gap-0.5 whitespace-normal py-2 text-left"
                        onClick={() => {
                          if (busy.current) return
                          if (roster.index === stateRef.current.session) return
                          commit(selectSession(stateRef.current, roster.index))
                          const empty = new Set<string>()
                          skippedRef.current = empty
                          setSkipped(empty)
                          setPhase({ kind: "idle" })
                        }}
                      >
                        <span className="font-medium">{roster.index}. oturum</span>
                        {extra ? (
                          <span className="block w-full truncate text-xs opacity-80">{extra}</span>
                        ) : null}
                        <span className="block text-xs opacity-80">
                          {roster.participants.length === 0
                            ? "CSV yok"
                            : `${roster.participants.length} kişi`}
                        </span>
                      </Button>
                    )
                  })}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" onClick={() => fileRef.current?.click()}>
                    <Upload />
                    CSV yükle
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setDialog("paste")}>
                    İsim yapıştır
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      if (!state.usingSample && state.participants.length > 0) setDialog("sample")
                      else commit(withSampleList(stateRef.current))
                    }}
                  >
                    Prova listesi
                  </Button>
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".csv,text/csv,text/plain"
                  multiple
                  className="hidden"
                  onChange={(event) => {
                    const files = event.target.files ? [...event.target.files] : []
                    event.target.value = ""
                    if (files.length > 0) void onFiles(files)
                  }}
                />
                <div className="space-y-2">
                  <Label htmlFor="sheet">Google E-Tablo</Label>
                  <Input
                    id="sheet"
                    value={state.sheetUrl}
                    placeholder="https://docs.google.com/spreadsheets/d/…"
                    onChange={(event) => {
                      commit({ ...stateRef.current, sheetUrl: event.target.value })
                      setSheetError("")
                    }}
                  />
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Switch
                        id="autosync"
                        checked={state.autoSync}
                        onCheckedChange={(checked) => commit({ ...stateRef.current, autoSync: checked })}
                      />
                      <Label htmlFor="autosync">Yeni yanıtları kendin al</Label>
                    </div>
                    <Button type="button" variant="outline" disabled={syncing} onClick={() => void syncSheet(true)}>
                      {syncing ? "Alınıyor" : "Şimdi al"}
                    </Button>
                  </div>
                  <p className="text-xs leading-5 text-muted-foreground">
                    Sunuculu sitede paylaşım “bağlantıya sahip olan herkes görüntüleyici” olmalı.
                    GitHub Pages’te CSV yükle. {syncStatus(lastSync, syncing)}
                  </p>
                  {sheetError ? <p className="text-xs leading-5 text-destructive">{sheetError}</p> : null}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="form">Form bağlantısı, sahnedeki QR</Label>
                  <Input
                    id="form"
                    value={state.formUrl}
                    placeholder="https://docs.google.com/forms/…"
                    onChange={(event) => commit({ ...stateRef.current, formUrl: event.target.value })}
                  />
                  <p className="text-xs leading-5 text-muted-foreground">
                    İsim yokken sahnede görünür. Basılı QR duruyorsa boş bırak.
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Katılımcılar</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex gap-2">
                  <Input
                    aria-label="İsim ekle"
                    value={draftName}
                    placeholder="İsim"
                    onChange={(event) => setDraftName(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter") return
                      event.preventDefault()
                      const result = addParticipant(stateRef.current, draftName, draftStudent)
                      commit(result.state)
                      if (result.error) toast.error(result.error)
                      else {
                        setDraftName("")
                        setDraftStudent("")
                      }
                    }}
                  />
                  <Input
                    aria-label="Öğrenci numarası"
                    value={draftStudent}
                    placeholder="Numara"
                    className="w-36 shrink-0"
                    onChange={(event) => setDraftStudent(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter") return
                      event.preventDefault()
                      const result = addParticipant(stateRef.current, draftName, draftStudent)
                      commit(result.state)
                      if (result.error) toast.error(result.error)
                      else {
                        setDraftName("")
                        setDraftStudent("")
                      }
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="İsmi ekle"
                    onClick={() => {
                      const result = addParticipant(stateRef.current, draftName, draftStudent)
                      commit(result.state)
                      if (result.error) toast.error(result.error)
                      else {
                        setDraftName("")
                        setDraftStudent("")
                      }
                    }}
                  >
                    <Plus />
                  </Button>
                </div>
                <Input
                  aria-label="Katılımcı ara"
                  value={query}
                  placeholder="İsim veya numara"
                  onChange={(event) => setQuery(event.target.value)}
                />
                {state.participants.length > 0 ? (
                  <p className="text-xs leading-5 text-muted-foreground">
                    {pool.length} kişi çekilebilir.
                    {state.repeatWinners
                      ? " Kazananlar tekrar çekilebilir."
                      : " Çıkanlar listede kalır, sistem seçmez."}
                  </p>
                ) : null}
                {state.participants.length === 0 ? (
                  <p className="text-sm leading-5 text-muted-foreground">
                    Bu oturumun listesi boş. CSV’yi sürükleyip bırakabilirsin.
                  </p>
                ) : (
                  <ul className="max-h-72 space-y-1 overflow-y-auto pr-1">
                    {visible.map((person) => {
                      const won = wonKeys.has(person.key)
                      return (
                        <li key={person.id} className="flex items-center gap-2 rounded-lg px-1 py-1">
                          {editingId === person.id ? (
                            <Input
                              autoFocus
                              value={editingName}
                              aria-label="İsmi düzelt"
                              onChange={(event) => setEditingName(event.target.value)}
                              onBlur={() => {
                                const result = renameParticipant(stateRef.current, person.id, editingName)
                                commit(result.state)
                                if (result.error) toast.error(result.error)
                                setEditingId(null)
                              }}
                              onKeyDown={(event) => {
                                if (event.key === "Enter") event.currentTarget.blur()
                                if (event.key === "Escape") setEditingId(null)
                              }}
                            />
                          ) : (
                            <button
                              type="button"
                              className="min-w-0 flex-1 text-left"
                              onClick={() => {
                                setEditingId(person.id)
                                setEditingName(person.name)
                              }}
                            >
                              <span translate="no" className="block truncate">
                                {person.name}
                              </span>
                              {person.studentId || person.detail ? (
                                <span className="block truncate text-xs text-muted-foreground">
                                  {person.studentId}
                                  {person.studentId && person.detail ? " · " : ""}
                                  {person.detail}
                                </span>
                              ) : null}
                            </button>
                          )}
                          {won ? <Badge variant="outline">Kazandı</Badge> : null}
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`${person.name} listeden çıksın`}
                            onClick={() => commit(removeParticipant(stateRef.current, person.id))}
                          >
                            <Trash2 />
                          </Button>
                        </li>
                      )
                    })}
                  </ul>
                )}
                {visible.length === 0 && state.participants.length > 0 ? (
                  <p className="text-sm text-muted-foreground">Bu aramada kimse yok.</p>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Bu oturumun çekilişleri</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {state.prizes.length === 0 ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => commit(openSessionDraws(stateRef.current))}
                  >
                    10 çekiliş aç
                  </Button>
                ) : null}
                <ul className="space-y-2">
                  {state.prizes.map((item, index) => {
                    const filled = currentWinners.filter((winner) => winner.prizeId === item.id).length
                    const current = prize?.id === item.id
                    return (
                      <li key={item.id} className="rounded-xl border border-border p-2">
                        <div className="flex items-center gap-2">
                          <Input
                            aria-label="Ödül adı"
                            value={item.name}
                            onChange={(event) =>
                              commit(updatePrize(stateRef.current, item.id, { name: event.target.value }))
                            }
                          />
                          <Input
                            aria-label="Kaç kişi kazanacak"
                            className="w-16"
                            type="number"
                            min={1}
                            max={30}
                            value={item.slots}
                            onChange={(event) =>
                              commit(
                                updatePrize(stateRef.current, item.id, {
                                  slots: Number(event.target.value),
                                }),
                              )
                            }
                          />
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <p className="text-xs text-muted-foreground">
                            {filled}/{item.slots} çıktı{current ? " · sıradaki" : ""}
                          </p>
                          <div className="flex">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label="Ödülü üste al"
                              disabled={index === 0}
                              onClick={() => commit(movePrize(stateRef.current, item.id, -1))}
                            >
                              <ChevronUp />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label="Ödülü alta al"
                              disabled={index === state.prizes.length - 1}
                              onClick={() => commit(movePrize(stateRef.current, item.id, 1))}
                            >
                              <ChevronDown />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label="Ödülü sil"
                              onClick={() => {
                                if (filled > 0) setDialog({ type: "drop-prize", id: item.id })
                                else commit(removePrize(stateRef.current, item.id))
                              }}
                            >
                              <Trash2 />
                            </Button>
                          </div>
                        </div>
                      </li>
                    )
                  })}
                </ul>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={() => commit(addPrize(stateRef.current, "Yeni ödül"))}>
                    <Plus />
                    Ödül ekle
                  </Button>
                </div>
              </CardContent>
            </Card>

            <div className="flex flex-wrap gap-2 pb-6">
              <Button
                type="button"
                variant="outline"
                disabled={state.winners.length === 0}
                onClick={() => downloadWinners(state)}
              >
                <Download />
                Kazananları indir
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={state.session >= SESSION_COUNT}
                onClick={() => setDialog("next-session")}
              >
                Sonraki oturum
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={currentWinners.length === 0}
                onClick={() => setDialog("reset-winners")}
              >
                Bu oturumu sıfırla
              </Button>
              <Button type="button" variant="ghost" onClick={() => setDialog("reset-all")}>
                Her şeyi sil
              </Button>
            </div>
          </aside>
        )}

        <div className={presentation ? "h-dvh" : "order-1 min-h-0 lg:order-2 lg:h-full"}>
          <StageView
            className={presentation ? "h-dvh min-h-0" : "h-full"}
            phase={phase}
            prizeName={prizeName}
            names={state.participants.map((person) => person.name)}
            total={state.participants.length}
            winnerIndex={winnerIndex != null && winnerIndex >= 0 ? winnerIndex : null}
            winners={currentWinners}
            formUrl={state.formUrl}
            usingSample={state.usingSample}
            skipped={skipped.size}
            canDraw={pool.length > 0 && phase.kind !== "spinning"}
            sound={state.sound}
            onDraw={() => startDraw(skippedRef.current)}
            onSpinEnd={onSpinEnd}
            onConfirm={confirmCurrent}
            onAbsent={absent}
            onUndo={() => {
              if (phaseRef.current.kind !== "idle") return
              commit(undoLastWinner(stateRef.current))
            }}
            onClearSkipped={() => {
              const empty = new Set<string>()
              skippedRef.current = empty
              setSkipped(empty)
            }}
            onShowSetup={presentation ? exitStage : undefined}
          />
        </div>
      </div>

      {dragOver ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-background/80 p-6 text-center backdrop-blur-sm">
          <div>
            <p className="font-display text-4xl">CSV dosyalarını bırak</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Dosya adındaki oturum numarası ilgili slota gider.
            </p>
          </div>
        </div>
      ) : null}

      <Dialog open={dialog === "paste"} onOpenChange={(open) => setDialog(open ? "paste" : null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>İsimleri yapıştır</DialogTitle>
            <DialogDescription>Her satıra isim ve öğrenci numarası. E-posta isteğe bağlı.</DialogDescription>
          </DialogHeader>
          <Textarea
            value={paste}
            onChange={(event) => setPaste(event.target.value)}
            className="min-h-40"
            placeholder={"Ayşe Yılmaz, 2020123456\nMehmet Kaya, 2020123789"}
          />
          <DialogFooter>
            <Button
              type="button"
              onClick={() => {
                const people = peopleFromText(paste)
                if (people.length === 0) {
                  toast.error("Yapıştırılan yerde isim ve öğrenci numarası yok.")
                  return
                }
                applyRows(people)
                setPaste("")
                setDialog(null)
              }}
            >
              Listeye ekle
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "sample"} onOpenChange={(open) => setDialog(open ? "sample" : null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Prova listesi gerçek isimlerin yerine geçer</DialogTitle>
            <DialogDescription>
              Şu anki katılımcılar ve kazananlar silinir. Yarınki listeyi CSV ile yeniden alırsın.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              onClick={() => {
                commit(withSampleList(stateRef.current))
                setDialog(null)
              }}
            >
              Prova listesini yükle
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "reset-winners"} onOpenChange={(open) => setDialog(open ? "reset-winners" : null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Bu oturumun kazananları silinsin mi?</DialogTitle>
            <DialogDescription>
              Liste durur. Bu oturumda çıkan numaralar yeniden çekilebilir. Önceki oturumların kaydı kalır.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              onClick={() => {
                commit({
                  ...stateRef.current,
                  winners: stateRef.current.winners.filter(
                    (winner) => winner.session !== stateRef.current.session,
                  ),
                })
                const empty = new Set<string>()
                skippedRef.current = empty
                setSkipped(empty)
                setPhase({ kind: "idle" })
                setDialog(null)
              }}
            >
              Bu oturumu sıfırla
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "next-session"} onOpenChange={(open) => setDialog(open ? "next-session" : null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Oturum {Math.min(state.session + 1, SESSION_COUNT)} açılsın mı?</DialogTitle>
            <DialogDescription>
              Bu oturumun listesi durur. Yeni oturum kendi CSV’sini bekler.
              {state.repeatWinners
                ? " Kazananlar tekrar çıksın açıksa önceki kazananlar da çekilebilir."
                : " Daha önce çıkan numaralar yeni listede görünür ama çekilmez."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              onClick={() => {
                commit(nextSession(stateRef.current))
                const empty = new Set<string>()
                skippedRef.current = empty
                setSkipped(empty)
                setPhase({ kind: "idle" })
                setDialog(null)
              }}
            >
              Sonraki oturum
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "reset-all"} onOpenChange={(open) => setDialog(open ? "reset-all" : null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Liste, ödüller ve kazananlar silinsin mi?</DialogTitle>
            <DialogDescription>Etkinlik adı durur. Bu geri alınmaz.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                const fresh = emptyState()
                commit({ ...fresh, title: stateRef.current.title })
                setPhase({ kind: "idle" })
                setSkipped(new Set())
                setDialog(null)
              }}
            >
              Her şeyi sil
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={typeof dialog === "object" && dialog !== null}
        onOpenChange={(open) => {
          if (!open) setDialog(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Bu ödülün kazananı da silinsin mi?</DialogTitle>
            <DialogDescription>
              Ödül kalkınca o çekilişin kaydı da silinir.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (typeof dialog === "object" && dialog) commit(removePrize(stateRef.current, dialog.id))
                setDialog(null)
              }}
            >
              Ödülü ve kazananı sil
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function importMessage(result: ImportResult, sampleCleared: boolean): string {
  if (result.added === 0) {
    if (result.skipped > 0 && result.merged === 0) return "Numarasız satırlar alınmadı. Öğrenci numarası şart."
    return result.merged > 0 ? "Yeni numara yok. Tekrar kayıtlar zaten tek bilete indirilmiş." : "Yeni isim yok."
  }
  const parts = [`${result.added} kişi eklendi`]
  if (result.merged > 0) parts.push(`${result.merged} tekrar numara tek bilete indirildi`)
  if (result.skipped > 0) parts.push(`${result.skipped} satır numarasız atlandı`)
  if (sampleCleared) parts.unshift("Prova listesi kalktı")
  return `${parts.join(". ")}.`
}

function peopleFromText(text: string): PersonRow[] {
  const people: PersonRow[] = []
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed) continue
    const email = trimmed.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] ?? ""
    const withoutEmail = email ? trimmed.replace(email, " ") : trimmed
    const parsed = extractStudentId(withoutEmail)
    const name = displayName(parsed.rest)
    if (!name || !parsed.studentId) continue
    people.push({ name, detail: email, studentId: parsed.studentId })
  }
  return people
}

function syncStatus(last: { at: string; added: number } | null, syncing: boolean): string {
  if (syncing) return "Bakılıyor."
  if (!last) return "Henüz alınmadı."
  const when = formatIstanbul(last.at)
  if (last.added === 0) return `Son bakış ${when}, yeni isim yok.`
  return `Son bakış ${when}, ${last.added} yeni isim.`
}

function downloadWinners(state: RaffleState) {
  const blob = new Blob([winnersCsv(state.winners)], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = "kura-kazananlar.csv"
  link.click()
  URL.revokeObjectURL(url)
}

function blocksDraw(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  return Boolean(target.closest("input, textarea, select, button, a, [role='switch']"))
}
