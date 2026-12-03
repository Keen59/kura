"use client"

import { useMemo } from "react"
import QRCode from "react-qr-code"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { Confetti } from "@/components/confetti"
import { PrizeWheel } from "@/components/prize-wheel"
import { Starfield } from "@/components/starfield"
import { isHttpsUrl } from "@/lib/sheet-url"
import { buildSlices } from "@/lib/wheel"
import type { Participant, Winner } from "@/lib/types"

export type StagePhase =
  | { kind: "idle" }
  | { kind: "spinning"; winner: Participant; prizeName: string; prizeId: string; slices: string[] }
  | { kind: "revealed"; winner: Participant; prizeName: string; prizeId: string; slices: string[] }

export function StageView({
  title,
  phase,
  prizeName,
  names,
  remaining,
  total,
  winners,
  formUrl,
  usingSample,
  skipped,
  canDraw,
  sound,
  onDraw,
  onConfirm,
  onAbsent,
  onUndo,
  onClearSkipped,
  onShowSetup,
  onSpinEnd,
  className,
}: {
  className?: string
  title: string
  phase: StagePhase
  prizeName: string
  names: string[]
  remaining: number
  total: number
  winners: Winner[]
  formUrl: string
  usingSample: boolean
  skipped: number
  canDraw: boolean
  sound: boolean
  onDraw: () => void
  onConfirm: () => void
  onAbsent: () => void
  onUndo: () => void
  onClearSkipped: () => void
  onShowSetup?: () => void
  onSpinEnd: () => void
}) {
  const spinning = phase.kind === "spinning"
  const revealed = phase.kind === "revealed"
  const currentPrize = (spinning || revealed ? phase.prizeName : prizeName) || "Ödül"
  const showQr = phase.kind === "idle" && isHttpsUrl(formUrl) && total === 0
  const winnerName = spinning || revealed ? phase.winner.name : null
  const nameKey = names.join("\u0001")
  const idleSlices = useMemo(
    () => buildSlices(nameKey ? nameKey.split("\u0001") : []),
    [nameKey],
  )
  const slices = spinning || revealed ? phase.slices : idleSlices

  return (
    <section
      className={cn(
        "stage-bg relative flex h-full min-h-[calc(100dvh-8.5rem)] flex-col overflow-hidden lg:min-h-0",
        className,
      )}
    >
      <Starfield />
      <div className="stage-grain pointer-events-none absolute inset-0 opacity-30" />
      <Confetti token={revealed ? phase.winner.id : ""} />
      <div className="relative flex items-start justify-between gap-4 px-5 pt-4 sm:px-8">
        <div>
          <p className="text-[11px] font-medium tracking-[0.32em] text-primary/85 uppercase">Gece kura</p>
          <p className="font-display mt-1 max-w-xl text-lg text-balance text-foreground/90 sm:text-2xl">{title}</p>
        </div>
        <div className="flex items-center gap-2">
          {usingSample ? (
            <p className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-[11px] font-medium tracking-wide text-primary uppercase">
              Prova listesi
            </p>
          ) : null}
          {onShowSetup ? (
            <Button type="button" variant="secondary" onClick={onShowSetup}>
              Kurulum
            </Button>
          ) : null}
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-2 text-center sm:px-10">
        <p className="text-xs font-medium tracking-[0.32em] text-primary uppercase">{currentPrize}</p>
        <div className="mt-3 w-full">
          <PrizeWheel
            slices={slices}
            winnerName={winnerName}
            spinning={spinning}
            spinKey={spinning ? `${phase.winner.id}-${phase.prizeId}` : ""}
            sound={sound}
            onLanded={onSpinEnd}
          />
        </div>
        {revealed ? (
          <p
            translate="no"
            className="font-display kura-arrive mt-4 max-w-4xl text-balance text-[clamp(1.5rem,4vw,2.4rem)] leading-[0.95] font-semibold"
          >
            {phase.winner.name}
          </p>
        ) : (
          <p className="mt-4 h-[1.2em]" />
        )}
        <p className="sr-only" aria-live="assertive">
          {revealed ? `${phase.winner.name}, ${phase.prizeName}` : ""}
        </p>
        <p className="mt-2 text-sm text-foreground/70">
          {total === 0
            ? "Katılımcılar gelince çark burada döner."
            : remaining === 0
              ? "Havuz bitti. Kazanan herkes bir kez çıktı."
              : spinning
                ? "Çark dönüyor"
                : `${remaining} kişi kaldı · ${total} kayıt`}
        </p>

        <div className="mt-5 flex w-full max-w-xl flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
          {revealed ? (
            <>
              <Button
                type="button"
                className="h-14 rounded-full px-8 text-base font-semibold"
                onClick={onConfirm}
              >
                Kazanan burada
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-14 rounded-full bg-background/30 px-8 text-base"
                onClick={onAbsent}
              >
                Salonda değil
              </Button>
            </>
          ) : (
            <Button
              type="button"
              className="h-14 rounded-full px-12 text-lg font-semibold tracking-wide shadow-[0_16px_50px_-18px] shadow-primary/70"
              disabled={!canDraw || spinning}
              onClick={onDraw}
            >
              {spinning ? "Çark dönüyor" : "Çarkı çevir"}
            </Button>
          )}
        </div>
        <p className="mt-3 max-w-md text-xs leading-5 text-foreground/55">
          {revealed
            ? "Onaylanan isim bir daha çıkmaz. Salonda olmayan kişi bu ödülü kaçırır, sonraki ödüllerde havuzda kalır."
            : "Kalan herkesin şansı eşit. Boşluk tuşu da çevirir."}
        </p>
        {skipped > 0 ? (
          <button
            type="button"
            className="mt-3 text-xs text-primary underline-offset-4 hover:underline"
            onClick={onClearSkipped}
          >
            Salonda olmayan {skipped} kişiyi bu ödül için geri al
          </button>
        ) : null}
        {showQr ? (
          <div className="mt-5 rounded-3xl bg-[#f8f4ff] p-3 text-[#140c22] shadow-[0_18px_50px_-18px] shadow-primary/50">
            <QRCode value={formUrl.trim()} size={120} bgColor="#f8f4ff" fgColor="#140c22" />
            <p className="mt-2 text-center text-[11px] font-semibold tracking-[0.16em] uppercase">Kayıt için okut</p>
          </div>
        ) : null}
      </div>

      <div className="relative shrink-0 border-t border-primary/15 px-5 py-3 sm:px-8">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] tracking-[0.22em] text-foreground/50 uppercase">Kazananlar</p>
          {winners.length > 0 && phase.kind === "idle" ? (
            <button
              type="button"
              className="text-xs text-foreground/60 underline-offset-4 hover:text-foreground hover:underline"
              onClick={onUndo}
            >
              Son kazanı geri al
            </button>
          ) : null}
        </div>
        {winners.length === 0 ? (
          <p className="mt-2 text-sm text-foreground/45">Henüz yok.</p>
        ) : (
          <ul className="mt-2 flex gap-2 overflow-x-auto pb-1">
            {[...winners].reverse().map((winner) => (
              <li
                key={winner.id}
                className="min-w-40 shrink-0 rounded-2xl border border-primary/20 bg-background/30 px-3 py-2"
              >
                <p className="text-[10px] tracking-[0.16em] text-primary uppercase">{winner.prizeName}</p>
                <p translate="no" className="font-display mt-1 truncate text-lg">
                  {winner.name}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
