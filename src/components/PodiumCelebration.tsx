import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Crown, FastForward, Home, RotateCcw, Sparkles } from 'lucide-react'
import { triggerConfettiBurst } from '../lib/fxSignals.ts'
import type { Team } from '../types/game.ts'
import type { AlphabetTurnRecord, CharadesTurnRecord, GameHistoryEntry } from '../types/storage.ts'

type Beat = 0 | 1 | 2 | 3 | 4

const RISER_STYLE: Record<1 | 2 | 3, { bg: string; shadow: string; heightClass: string }> = {
  1: {
    bg: 'linear-gradient(180deg, #FFD447 0%, #F59E0B 100%)',
    shadow: '#78350F',
    heightClass: 'h-[144px] sm:h-[208px]',
  },
  2: {
    bg: 'linear-gradient(180deg, #F3F4F6 0%, #9CA3AF 100%)',
    shadow: '#374151',
    heightClass: 'h-[108px] sm:h-[156px]',
  },
  3: {
    bg: 'linear-gradient(180deg, #F5B076 0%, #B45309 100%)',
    shadow: '#5C2B06',
    heightClass: 'h-[82px] sm:h-[120px]',
  },
}

function isCharadesTurn(
  turn: CharadesTurnRecord | AlphabetTurnRecord,
): turn is CharadesTurnRecord {
  return 'items' in turn
}

function Riser({
  team,
  place,
  revealed,
  suspense = false,
  reduced,
}: {
  team: Team | null
  place: 1 | 2 | 3
  revealed: boolean
  suspense?: boolean
  reduced: boolean
}) {
  const style = RISER_STYLE[place]
  const initial = (team?.name.trim()[0] ?? '?').toUpperCase()

  return (
    <div className="flex w-full max-w-[160px] flex-1 flex-col items-center justify-end gap-2">
      <motion.div
        initial={reduced ? false : { opacity: 0, y: 18, scale: 0.92 }}
        animate={
          revealed && team
            ? { opacity: 1, y: 0, scale: 1 }
            : { opacity: suspense ? 1 : 0.25, y: 8, scale: 0.94 }
        }
        transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 360, damping: 24 }}
        className="flex min-h-[104px] flex-col items-center justify-end gap-1.5 text-center"
      >
        {revealed && team ? (
          <>
            <div className={`relative ${place === 1 && !reduced ? 'stage-float' : ''}`}>
              {place === 1 ? (
                <Crown
                  aria-hidden
                  size={28}
                  strokeWidth={2.75}
                  className="mx-auto -mb-2 fill-amber text-amber drop-shadow-[0_2px_0_#07070c]"
                />
              ) : null}
              <div
                className={`grid place-items-center rounded-2xl border-[3px] border-ink font-display font-extrabold text-ink shadow-[0_5px_0_#07070c] ${
                  place === 1 ? 'h-16 w-16 text-3xl sm:h-18 sm:w-18' : 'h-13 w-13 text-2xl sm:h-15 sm:w-15'
                }`}
                style={{ backgroundColor: team.color }}
              >
                {initial}
              </div>
            </div>
            <span className="max-w-[128px] truncate text-xs font-extrabold text-cream sm:text-sm">
              {team.name}
            </span>
            <span
              className="rounded-full border border-ink px-2.5 py-0.5 font-display text-xs font-extrabold text-ink tabular-nums shadow-[0_2px_0_#07070c]"
              style={{ backgroundColor: team.color }}
            >
              {team.score} pts
            </span>
          </>
        ) : suspense ? (
          <div className="grid h-16 w-16 place-items-center rounded-2xl border-[3px] border-dashed border-amber bg-amber/15 font-display text-3xl font-extrabold text-amber">
            ?
          </div>
        ) : (
          <div aria-hidden="true" className="h-12 w-12 rounded-2xl border-2 border-dashed border-cream/20 bg-cream/5" />
        )}
      </motion.div>

      <motion.div
        initial={reduced ? false : { scaleY: 0.25, opacity: 0.5 }}
        animate={
          revealed
            ? { scaleY: 1, opacity: 1 }
            : { scaleY: suspense ? 0.55 : 0.35, opacity: suspense ? 0.85 : 0.35 }
        }
        transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 320, damping: 24 }}
        style={{
          transformOrigin: 'bottom center',
          background: style.bg,
          boxShadow: `inset 0 3px 0 rgb(255 255 255 / 0.45), 0 6px 0 ${style.shadow}`,
        }}
        className={`relative flex w-full flex-col items-center justify-start rounded-t-[20px] border-[3px] border-b-0 border-ink pt-3 ${style.heightClass}`}
      >
        <span className="font-display text-3xl leading-none font-extrabold text-ink sm:text-4xl">
          {place}
        </span>
      </motion.div>
    </div>
  )
}

export function PodiumCelebration({
  entry,
  reduced,
  onStep,
  onDrumroll,
  onVictory,
  onPlayAgain,
  onBackToSetup,
}: {
  entry: GameHistoryEntry
  reduced: boolean
  onStep: (rank: 1 | 2 | 3) => void
  onDrumroll: () => void
  onVictory: () => void
  onPlayAgain: () => void
  onBackToSetup: () => void
}) {
  const [beat, setBeat] = useState<Beat>(0)
  const timersRef = useRef<number[]>([])
  const finishedRef = useRef(false)
  const firedRef = useRef<Set<number>>(new Set())
  const callbacksRef = useRef({ onStep, onDrumroll, onVictory })

  useEffect(() => {
    callbacksRef.current = { onStep, onDrumroll, onVictory }
  }, [onDrumroll, onStep, onVictory])

  const { winners, isCoChampions, second, third, stats } = useMemo(() => {
    const sorted = [...entry.teams].sort((a, b) => b.score - a.score)
    const winnerSet = new Set(entry.winnerTeamIds)
    const first = sorted.filter((t) => winnerSet.has(t.id))
    const rest = sorted.filter((t) => !winnerSet.has(t.id))

    const totalWords = entry.turns.reduce((sum, turn) => {
      if (isCharadesTurn(turn)) {
        return sum + turn.items.filter((i) => i.outcome === 'got-it').length
      }
      return sum + turn.solved
    }, 0)

    const bestTurn = entry.turns.reduce<(CharadesTurnRecord | AlphabetTurnRecord) | null>(
      (best, turn) => (!best || turn.points > best.points ? turn : best),
      null,
    )

    const sweeps = entry.turns.reduce(
      (sum, turn) => sum + (!isCharadesTurn(turn) && turn.sweepBonus === 3 ? 1 : 0),
      0,
    )

    return {
      winners: first.length > 0 ? first : sorted.slice(0, 1),
      isCoChampions: first.length > 1,
      second: rest[0] ?? null,
      third: sorted.length >= 3 ? (rest[1] ?? null) : null,
      stats: { totalWords, bestTurn, sweeps },
    }
  }, [entry])

  const showSecond = !isCoChampions && second !== null
  const showThird = !isCoChampions && third !== null

  const clearTimers = () => {
    for (const id of timersRef.current) window.clearTimeout(id)
    timersRef.current = []
  }

  useEffect(() => {
    if (finishedRef.current) return
    let cancelled = false
    clearTimers()

    const fireFinal = () => {
      if (cancelled || finishedRef.current) return
      finishedRef.current = true
      setBeat(4)
      if (!firedRef.current.has(4)) {
        firedRef.current.add(4)
        callbacksRef.current.onVictory()
        triggerConfettiBurst([...entry.teams.map((t) => t.color), '#FFBE0B', '#FFFBF5'])
      }
    }

    if (reduced) {
      timersRef.current.push(window.setTimeout(fireFinal, 120))
      return () => {
        cancelled = true
        clearTimers()
      }
    }

    if (showThird) {
      timersRef.current.push(
        window.setTimeout(() => {
          if (cancelled || finishedRef.current) return
          setBeat(1)
          if (!firedRef.current.has(1)) {
            firedRef.current.add(1)
            callbacksRef.current.onStep(3)
          }
        }, 450),
      )
    }

    if (showSecond) {
      const at = showThird ? 1650 : 550
      timersRef.current.push(
        window.setTimeout(() => {
          if (cancelled || finishedRef.current) return
          setBeat(2)
          if (!firedRef.current.has(2)) {
            firedRef.current.add(2)
            callbacksRef.current.onStep(2)
          }
        }, at),
      )
    }

    const drumAt = showSecond ? (showThird ? 2850 : 1750) : 550
    timersRef.current.push(
      window.setTimeout(() => {
        if (cancelled || finishedRef.current) return
        setBeat(3)
        if (!firedRef.current.has(3)) {
          firedRef.current.add(3)
          callbacksRef.current.onDrumroll()
        }
      }, drumAt),
    )

    timersRef.current.push(window.setTimeout(fireFinal, drumAt + 1350))

    return () => {
      cancelled = true
      clearTimers()
    }
  }, [entry.teams, reduced, showSecond, showThird])

  const skipReveal = () => {
    finishedRef.current = true
    clearTimers()
    if (!firedRef.current.has(4)) {
      firedRef.current.add(4)
      callbacksRef.current.onVictory()
      triggerConfettiBurst([...entry.teams.map((t) => t.color), '#FFBE0B', '#FFFBF5'])
    }
    setBeat(4)
  }

  const isFinal = beat === 4
  const winnerTitle = winners.map((w) => w.name).join(' & ')
  const topScore = winners[0]?.score ?? 0

  return (
    <motion.div
      initial={reduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={reduced ? { duration: 0 } : { duration: 0.22 }}
      className="stage-grid fixed inset-0 z-30 flex flex-col justify-between overflow-hidden px-5 pt-safe pb-safe text-cream"
      style={{
        backgroundImage:
          beat >= 3
            ? `radial-gradient(ellipse at 50% 40%, rgb(255 190 11 / 0.26) 0%, rgb(255 190 11 / 0.08) 38%, transparent 68%), radial-gradient(rgb(255 251 245 / 0.05) 1.25px, transparent 1.25px)`
            : `radial-gradient(ellipse at 50% 44%, rgb(0 168 232 / 0.18) 0%, transparent 62%), radial-gradient(rgb(255 251 245 / 0.045) 1.25px, transparent 1.25px)`,
        backgroundSize: '100% 100%, 24px 24px',
      }}
      data-testid="podium-overlay"
    >
      {/* Pulsing angled spotlight beams */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-12 left-[10%] h-[78vh] w-40 -rotate-12 blur-2xl ${
          reduced ? 'opacity-25' : 'theater-beam-pulse'
        }`}
        style={{ background: 'linear-gradient(180deg, rgb(255 190 11 / 0.34) 0%, transparent 85%)' }}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-12 right-[10%] h-[78vh] w-40 rotate-12 blur-2xl ${
          reduced ? 'opacity-25' : 'theater-beam-pulse'
        }`}
        style={{ background: 'linear-gradient(180deg, rgb(255 190 11 / 0.34) 0%, transparent 85%)' }}
      />

      <div className="relative z-10 mx-auto flex w-full max-w-2xl shrink-0 flex-col items-center gap-2 pt-2 text-center">
        <AnimatePresence mode="wait">
          {!isFinal ? (
            <motion.div
              key={`suspense-${beat}`}
              initial={reduced ? false : { opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="flex flex-col items-center gap-2.5"
            >
              <span className="tactile-pill rounded-full border-2 border-amber/70 bg-ink/85 px-4 py-1 font-display text-xs font-extrabold tracking-wider text-amber uppercase">
                {beat === 0 && 'Lights down…'}
                {beat === 1 && third && `3rd Place: ${third.name}`}
                {beat === 2 && second && `2nd Place: ${second.name}`}
                {beat === 3 && 'Drumroll please…'}
              </span>
              <button
                type="button"
                onClick={skipReveal}
                className="inline-flex items-center gap-1 rounded-full border border-cream/25 bg-cream/10 px-3.5 py-1 text-xs font-bold text-cream/85 hover:bg-cream/20"
              >
                <FastForward aria-hidden size={13} strokeWidth={2.5} />
                Skip reveal
              </button>
            </motion.div>
          ) : (
            <motion.div
              key="winner"
              initial={reduced ? false : { opacity: 0, y: -14, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 360, damping: 22 }}
              className="flex flex-col items-center gap-2"
            >
              <span className="tactile-pill inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-amber px-4 py-1 font-display text-xs font-extrabold tracking-wider text-ink uppercase">
                <Crown aria-hidden size={15} strokeWidth={2.75} />
                {isCoChampions ? 'Co-Champions!' : 'Grand Champion!'}
                <Sparkles aria-hidden size={14} strokeWidth={2.75} />
              </span>
              <h1 className="font-display text-4xl leading-tight font-extrabold tracking-[-0.04em] text-cream drop-shadow-[0_4px_0_#07070c] sm:text-5xl">
                {winnerTitle}
              </h1>
              <span className="tactile-pill rounded-full border-2 border-ink bg-cream px-3.5 py-0.5 font-display text-sm font-extrabold text-ink tabular-nums">
                {topScore} pts
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Podium Stage */}
      <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col items-center justify-end pb-3">
        {isCoChampions ? (
          <div className="flex w-full flex-col items-center justify-end">
            <motion.div
              initial={reduced ? false : { opacity: 0, y: 18, scale: 0.94 }}
              animate={isFinal ? { opacity: 1, y: 0, scale: 1 } : { opacity: beat === 3 ? 0.9 : 0.25, y: 8, scale: 0.94 }}
              transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 360, damping: 24 }}
              className="mb-3 flex flex-wrap items-end justify-center gap-5"
            >
              {isFinal ? (
                winners.map((w) => (
                  <div key={w.id} className="flex flex-col items-center gap-1.5">
                    <div className={reduced ? '' : 'stage-float'}>
                      <Crown
                        aria-hidden
                        size={26}
                        strokeWidth={2.75}
                        className="mx-auto -mb-2 fill-amber text-amber drop-shadow-[0_2px_0_#07070c]"
                      />
                      <div
                        className="grid h-16 w-16 place-items-center rounded-2xl border-[3px] border-ink font-display text-3xl font-extrabold text-ink shadow-[0_5px_0_#07070c]"
                        style={{ backgroundColor: w.color }}
                      >
                        {(w.name.trim()[0] ?? '?').toUpperCase()}
                      </div>
                    </div>
                    <span className="max-w-[132px] truncate text-sm font-extrabold text-cream">
                      {w.name}
                    </span>
                  </div>
                ))
              ) : (
                <div className="grid h-16 w-16 place-items-center rounded-2xl border-[3px] border-dashed border-amber bg-amber/15 font-display text-3xl font-extrabold text-amber">
                  ?
                </div>
              )}
            </motion.div>
            <motion.div
              initial={reduced ? false : { scaleY: 0.3, opacity: 0.5 }}
              animate={isFinal ? { scaleY: 1, opacity: 1 } : { scaleY: beat === 3 ? 0.55 : 0.35, opacity: 0.7 }}
              transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 320, damping: 24 }}
              style={{
                transformOrigin: 'bottom center',
                background: 'linear-gradient(180deg, #FFD447 0%, #F59E0B 100%)',
                boxShadow: 'inset 0 3px 0 rgb(255 255 255 / 0.45), 0 6px 0 #78350F',
              }}
              className="flex h-[108px] w-full items-center justify-center rounded-t-[24px] border-[3px] border-b-0 border-ink sm:h-[136px]"
            >
              <span className="font-display text-2xl font-extrabold tracking-wide text-ink sm:text-3xl">
                #1 CO-CHAMPS
              </span>
            </motion.div>
          </div>
        ) : (
          <div className="flex w-full items-end justify-center gap-2.5 sm:gap-4">
            {showSecond ? (
              <Riser team={second} place={2} revealed={beat >= 2} reduced={reduced} />
            ) : null}
            <Riser
              team={winners[0] ?? null}
              place={1}
              revealed={isFinal}
              suspense={beat === 3}
              reduced={reduced}
            />
            {showThird ? (
              <Riser team={third} place={3} revealed={beat >= 1} reduced={reduced} />
            ) : null}
          </div>
        )}
        <div
          aria-hidden="true"
          className="h-3 w-full rounded-full border-2 border-ink bg-cream/20 shadow-[0_4px_0_#07070c]"
        />
      </div>

      {/* Match Highlights & Actions */}
      <AnimatePresence>
        {isFinal ? (
          <motion.footer
            initial={reduced ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 360, damping: 26 }}
            className="relative z-10 mx-auto flex w-full max-w-xl shrink-0 flex-col gap-3"
          >
            <div className="grid grid-cols-3 gap-2 rounded-2xl border-2 border-cream/20 bg-ink/75 p-3 text-center backdrop-blur-sm">
              <div>
                <p className="font-display text-2xl font-extrabold tabular-nums text-cream">
                  {entry.turnsPlayed}
                </p>
                <p className="text-[11px] font-bold tracking-wider text-cream/65 uppercase">Turns</p>
              </div>
              <div>
                <p className="font-display text-2xl font-extrabold tabular-nums text-emerald">
                  {stats.totalWords}
                </p>
                <p className="text-[11px] font-bold tracking-wider text-cream/65 uppercase">Words</p>
              </div>
              <div>
                <p className="font-display text-2xl font-extrabold tabular-nums text-amber">
                  {stats.sweeps > 0
                    ? `${stats.sweeps}`
                    : stats.bestTurn
                      ? `+${Math.max(0, stats.bestTurn.points)}`
                      : '0'}
                </p>
                <p className="text-[11px] font-bold tracking-wider text-cream/65 uppercase">
                  {stats.sweeps > 0 ? 'Sweeps' : 'Best Turn'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onPlayAgain}
                className="tactile-btn inline-flex h-14 items-center justify-center gap-2 rounded-2xl border-[3px] border-ink bg-amber font-display text-lg font-extrabold text-ink sm:text-xl"
                style={{ ['--btn-shadow' as string]: '#92400E' }}
              >
                <RotateCcw aria-hidden size={20} strokeWidth={2.75} />
                <span>Play Again</span>
              </button>
              <button
                type="button"
                onClick={onBackToSetup}
                className="tactile-btn inline-flex h-14 items-center justify-center gap-2 rounded-2xl border-[3px] border-ink bg-cream font-display text-lg font-extrabold text-ink sm:text-xl"
                style={{ ['--btn-shadow' as string]: '#07070c' }}
              >
                <Home aria-hidden size={20} strokeWidth={2.75} />
                <span>Setup</span>
              </button>
            </div>
          </motion.footer>
        ) : (
          <div className="h-[116px] shrink-0" />
        )}
      </AnimatePresence>
    </motion.div>
  )
}
