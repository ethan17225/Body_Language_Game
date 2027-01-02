import { useEffect, useRef } from 'react'
import { motion } from 'motion/react'
import { ArrowRight, Flame, Sparkles, Trophy } from 'lucide-react'
import {
  alphabetBestStreak,
  alphabetSlotPoints,
  alphabetStreakBonus,
  alphabetTurnPoints,
  solvedCount,
} from '../../hooks/alphabetEngine.ts'
import { activeTeam } from '../../hooks/gameEngine.ts'
import { isLastTurnOfFinalRound, settleBetPoints } from '../../lib/allInBet.ts'
import { triggerConfettiBurst, triggerRoundBurst } from '../../lib/fxSignals.ts'
import { sideRequestBonusPoints } from '../../lib/sideRequest.ts'
import { getContrastTextColor, getContrastTone } from '../../lib/teamTheme.ts'
import type { AlphabetAction, AlphabetLetterStatus, AlphabetState } from '../../types/alphabet.ts'
import { AllInRecapBanner } from '../AllInRecapBanner.tsx'
import { FinalRoundDecisionPanel } from '../FinalRoundDecisionPanel.tsx'
import { SoundToggle } from '../SoundToggle.tsx'
import { TeamAvatar } from '../TeamAvatar.tsx'
import { AlphabetRibbon } from './AlphabetRibbon.tsx'

const MEDALS = ['🥇', '🥈', '🥉']

export function AlphabetRecapScreen({
  state,
  muted,
  reduced,
  dispatch,
  onTap,
  onEndGame,
  onToggleMuted,
  onBetSettleFx,
}: {
  state: AlphabetState
  muted: boolean
  reduced: boolean
  dispatch: (action: AlphabetAction) => void
  onTap: () => void
  onEndGame: () => void
  onToggleMuted: () => void
  onBetSettleFx: (won: boolean) => void
}) {
  const team = activeTeam(state)
  const solved = solvedCount(state.slots)
  const rawTurnScore = alphabetTurnPoints(state)
  const streakBonus = alphabetStreakBonus(state.turnOutcomes)
  const bestStreak = alphabetBestStreak(state.turnOutcomes)
  const { finalPoints: settledWordScore } = settleBetPoints(rawTurnScore, state.turnBet, bestStreak)
  const sideBonus = sideRequestBonusPoints(state.turnSideRequest)
  const turnScore = settledWordScore + sideBonus
  const slotPts = alphabetSlotPoints(state.slots, state.turnOutcomes)
  const signed = turnScore > 0 ? `+${turnScore}` : String(turnScore)
  const max = Math.max(1, ...state.teams.map((entry) => Math.max(0, entry.score)))
  const fired = useRef(false)
  const sweep = state.sweepBonus === 3
  const ranked = [...state.teams].sort((a, b) => b.score - a.score)
  const teamTextColor = getContrastTextColor(team.color)
  const teamTone = getContrastTone(team.color)
  const betAccepted = state.turnBet?.status === 'accepted'
  const showFinalDecision = isLastTurnOfFinalRound(
    state.roundNumber,
    state.targetRounds,
    state.activeTeamIndex,
    state.teams.length,
  )

  useEffect(() => {
    if (fired.current) return
    fired.current = true
    if (betAccepted) return
    if (sweep) {
      triggerRoundBurst('SWEEP', solved, 3)
      triggerConfettiBurst([...state.teams.map((entry) => entry.color), '#F5BD4B', '#F8F5EC'])
    } else if (solved > 0) {
      triggerConfettiBurst(state.teams.map((entry) => entry.color))
    }
  }, [betAccepted, solved, state.teams, sweep])

  return (
    <section className="stage-grid flex h-full flex-col text-cream">
      <div
        style={{
          backgroundColor: team.color,
          color: teamTextColor,
          backgroundImage: 'radial-gradient(rgb(20 41 56 / 0.09) 1.25px, transparent 1.25px)',
          backgroundSize: '18px 18px',
        }}
        className="shrink-0 border-b-[3px] border-ink shadow-[0_6px_0_var(--ink-shadow)]"
      >
        <div className="mx-auto w-full max-w-xl px-5 pt-3 pb-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <TeamAvatar team={team} size="md" className="shadow-[0_3px_0_var(--ink-shadow)]" />
              <div className="min-w-0">
                <span className="inline-block rounded-full border-2 border-ink bg-cream/90 px-3 py-0.5 font-display text-xs font-extrabold tracking-wider text-ink uppercase">
                  Rd {state.roundNumber}/{state.targetRounds} · Turn {state.turnNumber} Recap
                </span>
                <h1 className="mt-1 truncate font-display text-4xl leading-none font-extrabold tracking-[-0.04em] sm:text-5xl">
                  {team.name}
                </h1>
              </div>
            </div>
            <SoundToggle muted={muted} tone={teamTone} onToggle={onToggleMuted} />
          </div>

          <motion.p
            initial={reduced ? false : { scale: 0.9, opacity: 0, y: 8 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 20 }}
            className="mt-2 font-display text-3xl font-extrabold tabular-nums sm:text-4xl"
          >
            {signed} this turn
          </motion.p>

          {sweep || bestStreak >= 2 || state.turnSideRequest ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {sweep ? (
                <motion.p
                  initial={reduced ? false : { scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 18, delay: 0.1 }}
                  className="tactile-pill inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-ink px-4 py-1.5 font-display text-sm font-extrabold tracking-wide text-amber uppercase"
                >
                  <Sparkles aria-hidden size={15} strokeWidth={2.75} />
                  PERFECT SWEEP! +3 BONUS
                </motion.p>
              ) : null}
              {bestStreak >= 2 ? (
                <span className="inline-flex items-center gap-1 rounded-full border-2 border-ink bg-cream px-3 py-1 text-xs font-extrabold text-ink">
                  <Flame aria-hidden size={13} strokeWidth={2.75} className="text-terracotta" />
                  Best streak {bestStreak}×{streakBonus > 0 ? ` · +${streakBonus} bonus` : ''}
                </span>
              ) : null}
              {state.turnSideRequest &&
              (state.turnSideRequest.status === 'completed' ||
                state.turnSideRequest.status === 'failed' ||
                state.turnSideRequest.status === 'refused') ? (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border-2 border-ink px-3 py-1 text-xs font-extrabold ${
                    state.turnSideRequest.status === 'completed'
                      ? 'bg-emerald text-cream'
                      : 'bg-cream/70 text-ink/75'
                  }`}
                >
                  <span aria-hidden>{state.turnSideRequest.offer.emoji}</span>
                  {state.turnSideRequest.offer.titleEn}
                  {state.turnSideRequest.status === 'completed'
                    ? ` +${state.turnSideRequest.offer.rewardPoints}`
                    : state.turnSideRequest.status === 'failed'
                      ? ' · failed'
                      : ' · skipped'}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <div className="stage-scroll mx-auto min-h-0 w-full max-w-xl flex-1 overflow-y-auto overscroll-contain px-5 py-5">
        {betAccepted && state.turnBet ? (
          <AllInRecapBanner
            bet={state.turnBet}
            rawPoints={rawTurnScore}
            bestStreak={bestStreak}
            reduced={reduced}
            onSettleFx={onBetSettleFx}
          />
        ) : null}
        <h2 className="font-display text-2xl font-extrabold">Ladder trophy</h2>
        <div className="mt-2">
          <AlphabetRibbon slots={state.slots} reduced={reduced} teamColor={team.color} />
        </div>

        <h2 className="mt-7 font-display text-2xl font-extrabold">Scores</h2>
        <ol className="mt-3 space-y-3.5">
          {ranked.map((entry, idx) => (
            <li key={entry.id}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="inline-flex min-w-0 items-center gap-2">
                  <span aria-hidden className="text-lg">
                    {MEDALS[idx] ?? '•'}
                  </span>
                  <TeamAvatar team={entry} size="xs" />
                  <span className={`truncate ${entry.id === team.id ? 'font-extrabold' : 'font-medium'}`}>
                    {entry.name}
                  </span>
                </span>
                <span className="font-display text-2xl font-extrabold tabular-nums">{entry.score}</span>
              </div>
              <div className="mt-1.5 h-3.5 overflow-hidden rounded-full border border-frost/25 bg-ink-surface/80">
                <motion.div
                  className="h-full w-full origin-left rounded-full"
                  style={{ backgroundColor: entry.color }}
                  initial={reduced ? false : { scaleX: 0 }}
                  animate={{ scaleX: Math.max(0, entry.score) / max }}
                  transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 150, damping: 20, delay: idx * 0.05 }}
                />
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-7 flex items-baseline justify-between gap-2">
          <h2 className="font-display text-2xl font-extrabold">This turn</h2>
          <span className="text-xs font-semibold text-cream/60">Tap any word to flip result</span>
        </div>
        <ul className="mt-3 space-y-2.5 pb-2">
          {state.slots.map((slot, index) => (
            <motion.li
              key={`${slot.word.id}-${index}`}
              initial={reduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={
                reduced
                  ? { duration: 0 }
                  : { delay: Math.min(index, 14) * 0.03, duration: 0.2, ease: [0.23, 1, 0.32, 1] }
              }
            >
              <button
                type="button"
                onClick={() => {
                  onTap()
                  dispatch({ type: 'TOGGLE_RECAP', index })
                }}
                className="tactile-btn tactile-btn-sm flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border-2 border-ink bg-cream px-4 py-2 text-left text-ink"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border-2 border-ink bg-amber font-display text-lg font-extrabold text-ink">
                    {slot.letter}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-lg font-bold">{slot.word.word}</span>
                    <span className="block truncate text-sm font-medium text-ink/65">
                      <span lang="vi">{slot.word.vi}</span>
                      <span className="text-ink/40"> · {slot.word.category}</span>
                    </span>
                  </span>
                </span>
                <StatusChip status={slot.status} points={slotPts[index]} />
              </button>
            </motion.li>
          ))}
        </ul>
      </div>

      <div className="mx-auto w-full max-w-xl border-t border-cream/15 px-5 pt-3 pb-safe">
        {showFinalDecision ? (
          <FinalRoundDecisionPanel
            roundNumber={state.roundNumber}
            targetRounds={state.targetRounds}
            teams={state.teams}
            onFinish={() => {
              onTap()
              onEndGame()
            }}
            onExtend={(extraRounds) => {
              onTap()
              dispatch({ type: 'EXTEND_ROUNDS', extraRounds })
            }}
          />
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                onTap()
                dispatch({ type: 'NEXT_TEAM' })
              }}
              className="tactile-btn inline-flex h-15 w-full items-center justify-center gap-2 rounded-2xl border-[3px] border-ink font-display text-2xl font-extrabold"
              style={{
                backgroundColor: team.color,
                color: teamTextColor,
                ['--btn-shadow' as string]: 'var(--ink-shadow)',
              }}
            >
              <span>Next Team</span>
              <ArrowRight aria-hidden size={22} strokeWidth={3} />
            </button>
            <button
              type="button"
              onClick={() => {
                onTap()
                onEndGame()
              }}
              className="tactile-btn tactile-btn-sm mt-2.5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-amber/70 bg-amber/15 font-display text-base font-extrabold text-amber"
            >
              <Trophy aria-hidden size={18} strokeWidth={2.5} />
              <span>Finish & Podium</span>
            </button>
          </>
        )}
      </div>
    </section>
  )
}

function StatusChip({ status, points }: { status: AlphabetLetterStatus; points?: number }) {
  const label =
    status === 'got-it'
      ? points && points > 1
        ? `Got it +${points}`
        : 'Got it'
      : status === 'passed'
        ? 'Pass'
        : status === 'foul'
          ? 'Foul'
          : status === 'current'
            ? 'Open'
            : 'Skip'
  const tone =
    status === 'got-it'
      ? 'bg-emerald text-cream border-ink'
      : status === 'passed'
        ? 'bg-amber text-ink border-ink'
        : status === 'foul'
          ? 'bg-foul text-cream border-ink'
          : 'bg-ink/15 text-ink border-ink/25'
  return (
    <span className={`shrink-0 rounded-full border-2 px-3 py-1 text-sm font-extrabold ${tone}`}>
      {label}
    </span>
  )
}
