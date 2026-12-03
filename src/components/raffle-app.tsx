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
import { extractPeople, parseCsv } from "@/lib/csv"
import { parseSheetTarget } from "@/lib/sheet-url"
import { displayName, formatIstanbul } from "@/lib/names"
import {
  activePrize,
  addParticipant,
  addPrize,
  confirmWinner,
  eligible,
  emptyState,
  ensurePrize,
  mergeParticipants,
  movePrize,
  pickOne,
  removeParticipant,
  removePrize,
  renameParticipant,
  undoLastWinner,
  updatePrize,
  withSampleList,
  winnersCsv,
  buildReel,
  frameDelay,
} from "@/lib/raffle"
import { playFanfare, playTick } from "@/lib/sound"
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

  const onFile = useCallback(
    async (file: File) => {
      const text = await file.text()
      const people = extractPeople(parseCsv(text))
      if (people.length === 0) {
        toast.error("Dosyada isim bulunamadı. Form yanıtlarının CSV'sini yükle.")
        return
      }
      applyRows(people)
    },
    [applyRows],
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
      const pool = eligible(ensured.state).filter((person) => !skip.has(person.key))
      if (pool.length === 0) {
        toast.message(
          skip.size > 0 ? "Bu ödül için salonda kimse kalmadı." : "Çekilecek kimse kalmadı.",
        )
        return
      }
      const winner = pickOne(pool)
      if (!winner) return
      busy.current = true
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      const reel = reduced ? [winner.name] : buildReel(
        pool.map((person) => person.name),
        winner.name,
      )
      const prizeName = ensured.prize.name
      const prizeId = ensured.prize.id
      setPhase({
        kind: "spinning",
        name: reel[0] ?? winner.name,
        fast: !reduced,
        prizeName,
        prizeId,
      })
      let at = 0
      reel.forEach((name, index) => {
        at += reduced ? 320 : frameDelay(index, reel.length)
        const timer = window.setTimeout(() => {
          const last = index === reel.length - 1
          if (!last) {
            setPhase({
              kind: "spinning",
              name,
              fast: index < reel.length * 0.62,
              prizeName,
              prizeId,
            })
            if (stateRef.current.sound && !reduced) playTick(index, reel.length)
            return
          }
          setPhase({ kind: "revealed", winner, prizeName, prizeId })
          if (stateRef.current.sound) playFanfare()
          busy.current = false
        }, at)
        timers.current.push(timer)
      })
    },
    [clearTimers, commit],
  )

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
      person.detail.toLocaleLowerCase("tr").includes(needle)
    )
  })
  const wonKeys = new Set(state.winners.map((winner) => winner.key))

  return (
    <div
      className="min-h-dvh lg:h-dvh lg:overflow-hidden"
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
        const file = event.dataTransfer.files[0]
        if (file) void onFile(file)
      }}
    >
      {!presentation ? (
        <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-4 py-3 sm:px-6">
          <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
            <p className="text-[11px] font-medium tracking-[0.28em] text-primary uppercase">Kura</p>
            <input
              aria-label="Etkinlik adı"
              value={state.title}
              onChange={(event) => {
                const title = event.target.value
                commit({ ...stateRef.current, title })
              }}
              className="font-display w-full bg-transparent text-2xl outline-none placeholder:text-foreground/30"
              placeholder="Etkinlik adı"
            />
          </div>
          <Badge variant="secondary">{pool.length} kaldı</Badge>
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
            ? "h-dvh"
            : "grid lg:h-[calc(100dvh-4.25rem)] lg:min-h-0 lg:grid-cols-[minmax(20rem,25rem)_minmax(0,1fr)]"
        }
      >
        {presentation ? null : (
          <aside className="order-2 space-y-4 px-4 py-4 sm:px-6 lg:order-1 lg:overflow-y-auto">
            <Card>
              <CardHeader>
                <CardTitle>İsimleri al</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm leading-5 text-muted-foreground">
                  Form yanıtlarından CSV indir ya da bağlı E-Tablonun bağlantısını yapıştır. Aynı isim tek
                  bilet sayılır. Kazanan bir daha çıkmaz.
                </p>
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
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    event.target.value = ""
                    if (file) void onFile(file)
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
                    placeholder="Tek isim ekle"
                    onChange={(event) => setDraftName(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter") return
                      event.preventDefault()
                      const result = addParticipant(stateRef.current, draftName)
                      commit(result.state)
                      if (result.error) toast.error(result.error)
                      else setDraftName("")
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="İsmi ekle"
                    onClick={() => {
                      const result = addParticipant(stateRef.current, draftName)
                      commit(result.state)
                      if (result.error) toast.error(result.error)
                      else setDraftName("")
                    }}
                  >
                    <Plus />
                  </Button>
                </div>
                <Input
                  aria-label="Katılımcı ara"
                  value={query}
                  placeholder="Ara"
                  onChange={(event) => setQuery(event.target.value)}
                />
                {state.participants.length === 0 ? (
                  <p className="text-sm leading-5 text-muted-foreground">
                    Liste boş. CSV dosyasını sürükleyip bırakabilirsin.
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
                                if (won) return
                                setEditingId(person.id)
                                setEditingName(person.name)
                              }}
                            >
                              <span translate="no" className={`block truncate ${won ? "text-muted-foreground line-through" : ""}`}>
                                {person.name}
                              </span>
                              {person.detail ? (
                                <span className="block truncate text-xs text-muted-foreground">{person.detail}</span>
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
                <CardTitle>Ödüller</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {state.prizes.length === 0 ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      let next = stateRef.current
                      for (const name of ["1. ödül", "2. ödül", "3. ödül"]) next = addPrize(next, name)
                      commit(next)
                    }}
                  >
                    Üç ödül aç
                  </Button>
                ) : null}
                <ul className="space-y-2">
                  {state.prizes.map((item, index) => {
                    const filled = state.winners.filter((winner) => winner.prizeId === item.id).length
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
                variant="ghost"
                disabled={state.winners.length === 0}
                onClick={() => setDialog("reset-winners")}
              >
                Kazananları sıfırla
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
            title={state.title.trim() || "Etkinlik çekilişi"}
            phase={phase}
            prizeName={prizeName}
            remaining={pool.length}
            total={state.participants.length}
            winners={state.winners}
            formUrl={state.formUrl}
            usingSample={state.usingSample}
            skipped={skipped.size}
            canDraw={pool.length > 0 && phase.kind !== "spinning"}
            onDraw={() => startDraw(skippedRef.current)}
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
            <p className="font-display text-4xl">CSV dosyasını bırak</p>
            <p className="mt-2 text-sm text-muted-foreground">Form yanıtları listeye eklenecek.</p>
          </div>
        </div>
      ) : null}

      <Dialog open={dialog === "paste"} onOpenChange={(open) => setDialog(open ? "paste" : null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>İsimleri yapıştır</DialogTitle>
            <DialogDescription>Her satıra bir kişi. E-posta varsa yanına yazabilirsin.</DialogDescription>
          </DialogHeader>
          <Textarea
            value={paste}
            onChange={(event) => setPaste(event.target.value)}
            className="min-h-40"
            placeholder={"Ayşe Yılmaz\nMehmet Kaya, mehmet@example.com"}
          />
          <DialogFooter>
            <Button
              type="button"
              onClick={() => {
                const people = peopleFromText(paste)
                if (people.length === 0) {
                  toast.error("Yapıştırılan yerde isim yok.")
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
            <DialogTitle>Kazananlar silinsin mi?</DialogTitle>
            <DialogDescription>
              İsimler listede kalır, herkes yeniden çekilebilir. Provadan sonra bunu kullan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              onClick={() => {
                commit({ ...stateRef.current, winners: [] })
                const empty = new Set<string>()
                skippedRef.current = empty
                setSkipped(empty)
                setPhase({ kind: "idle" })
                setDialog(null)
              }}
            >
              Kazananları sıfırla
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
              Ödül kalkınca o ödülü kazanan kişi havuza döner ve yeniden çıkabilir.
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
    return result.merged > 0 ? "Yeni isim yok. Tekrar kayıtlar zaten tek bilete indirilmiş." : "Yeni isim yok."
  }
  const parts = [`${result.added} kişi eklendi`]
  if (result.merged > 0) parts.push(`${result.merged} tekrar kayıt tek bilete indirildi`)
  if (sampleCleared) parts.unshift("Prova listesi kalktı")
  return `${parts.join(". ")}.`
}

function peopleFromText(text: string): PersonRow[] {
  const people: PersonRow[] = []
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed) continue
    const email = trimmed.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] ?? ""
    const name = displayName(email ? trimmed.replace(email, "").replace(/[\s,;|–—-]+$/g, "") : trimmed)
    if (!name) continue
    people.push({ name, detail: email })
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
