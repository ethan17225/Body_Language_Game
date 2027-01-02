import { useEffect, useRef } from 'react'
import { motion } from 'motion/react'
import { ArrowRight, Flame, Trophy } from 'lucide-react'
import { activeTeam, turnItemPoints, turnPoints, turnStreakBonus } from '../hooks/gameEngine.ts'
import { isLastTurnOfFinalRound, settleBetPoints } from '../lib/allInBet.ts'
import { triggerConfettiBurst } from '../lib/fxSignals.ts'
import { sideRequestBonusPoints } from '../lib/sideRequest.ts'
import { getContrastTextColor, getContrastTone } from '../lib/teamTheme.ts'
import type { Action, GameState, Outcome } from '../types/game.ts'
import { AllInRecapBanner } from './AllInRecapBanner.tsx'
import { FinalRoundDecisionPanel } from './FinalRoundDecisionPanel.tsx'
import { SoundToggle } from './SoundToggle.tsx'
import { TeamAvatar } from './TeamAvatar.tsx'

function bestStreakFor(items: GameState['turnItems']): number {
  let best = 0
  let cur = 0
  for (const item of items) {
    if (item.outcome === 'got-it') {
      cur += 1
      if (cur > best) best = cur
    } else {
      cur = 0
    }
  }
  return best
}

const MEDALS = ['🥇', '🥈', '🥉']

export function RecapScreen({
  state,
  reduced,
  dispatch,
  onTap,
  onEndGame,
  onToggleMuted,
  onBetSettleFx,
}: {
  state: GameState
  reduced: boolean
  dispatch: (action: Action) => void
  onTap: () => void
  onEndGame: () => void
  onToggleMuted: () => void
  onBetSettleFx: (won: boolean) => void
}) {
  const team = activeTeam(state)
  const rawScored = turnPoints(state.turnItems)
  const itemPts = turnItemPoints(state.turnItems)
  const streakBonus = turnStreakBonus(state.turnItems)
  const bestStreak = bestStreakFor(state.turnItems)
  const { finalPoints: settledWordPoints } = settleBetPoints(rawScored, state.turnBet, bestStreak)
  const sideBonus = sideRequestBonusPoints(state.turnSideRequest)
  const scored = settledWordPoints + sideBonus
  const signed = scored > 0 ? `+${scored}` : String(scored)
  const max = Math.max(1, ...state.teams.map((entry) => Math.max(0, entry.score)))
  const fired = useRef(false)
  const gotCount = state.turnItems.filter((item) => item.outcome === 'got-it').length
  const passCount = state.turnItems.filter((item) => item.outcome === 'passed').length
  const foulCount = state.turnItems.filter((item) => item.outcome === 'foul').length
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
    if (scored > 0) {
      triggerConfettiBurst(state.teams.map((entry) => entry.color))
    }
  }, [betAccepted, scored, state.teams])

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
            <SoundToggle muted={state.muted} tone={teamTone} onToggle={onToggleMuted} />
          </div>

          <motion.p
            initial={reduced ? false : { scale: 0.9, opacity: 0, y: 8 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 20 }}
            className="mt-2 font-display text-3xl font-extrabold tabular-nums sm:text-4xl"
          >
            {signed} this turn
          </motion.p>

          <div className="mt-3 flex flex-wrap gap-2">
            <span className="rounded-full border-2 border-ink bg-emerald px-3 py-0.5 text-xs font-extrabold text-cream">
              {gotCount} Got it
            </span>
            <span className="rounded-full border-2 border-ink bg-amber px-3 py-0.5 text-xs font-extrabold text-ink">
              {passCount} Pass
            </span>
            {foulCount > 0 ? (
              <span className="rounded-full border-2 border-ink bg-foul px-3 py-0.5 text-xs font-extrabold text-cream">
                {foulCount} Foul
              </span>
            ) : null}
            {bestStreak >= 2 ? (
              <span className="inline-flex items-center gap-1 rounded-full border-2 border-ink bg-cream px-3 py-0.5 text-xs font-extrabold text-ink">
                <Flame aria-hidden size={13} strokeWidth={2.75} className="text-terracotta" />
                Best streak {bestStreak}×{streakBonus > 0 ? ` · +${streakBonus} bonus` : ''}
              </span>
            ) : null}
            {state.turnSideRequest &&
            (state.turnSideRequest.status === 'completed' ||
              state.turnSideRequest.status === 'failed' ||
              state.turnSideRequest.status === 'refused') ? (
              <span
                className={`inline-flex items-center gap-1 rounded-full border-2 border-ink px-3 py-0.5 text-xs font-extrabold ${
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
        </div>
      </div>

      <div className="stage-scroll mx-auto min-h-0 w-full max-w-xl flex-1 overflow-y-auto overscroll-contain px-5 py-5">
        {betAccepted && state.turnBet ? (
          <AllInRecapBanner
            bet={state.turnBet}
            rawPoints={rawScored}
            bestStreak={bestStreak}
            reduced={reduced}
            onSettleFx={onBetSettleFx}
          />
        ) : null}
        <h2 className="font-display text-2xl font-extrabold">Scores</h2>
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

        <div className="mt-8 flex items-baseline justify-between gap-2">
          <h2 className="font-display text-2xl font-extrabold">This turn</h2>
          {state.turnItems.length > 0 ? (
            <span className="text-xs font-semibold text-cream/60">Tap any word to flip result</span>
          ) : null}
        </div>
        {state.turnItems.length === 0 ? (
          <p className="mt-3 rounded-2xl border-2 border-frost/25 bg-ink-surface/65 px-4 py-6 text-center text-cream/80">
            Time ran out before a word landed.
          </p>
        ) : (
          <ul className="mt-3 space-y-2.5 pb-2">
            {state.turnItems.map((item, index) => (
              <motion.li
                key={`${item.card.id}-${index}`}
                initial={reduced ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  reduced
                    ? { duration: 0 }
                    : { delay: Math.min(index, 12) * 0.035, duration: 0.22, ease: [0.23, 1, 0.32, 1] }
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
                  <span className="min-w-0">
                    <span className="block text-lg font-bold">{item.card.text}</span>
                    <span lang="vi" className="block text-sm font-medium text-ink/65">
                      {item.card.vi}
                    </span>
                  </span>
                  <OutcomeChip outcome={item.outcome} points={itemPts[index]} />
                </button>
              </motion.li>
            ))}
          </ul>
        )}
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

function OutcomeChip({ outcome, points }: { outcome: Outcome; points?: number }) {
  const label =
    outcome === 'got-it'
      ? points && points > 1
        ? `Got it +${points}`
        : 'Got it'
      : outcome === 'passed'
        ? 'Pass'
        : 'Foul'
  const tone =
    outcome === 'got-it'
      ? 'bg-emerald text-cream border-ink'
      : outcome === 'passed'
        ? 'bg-amber text-ink border-ink'
        : 'bg-foul text-cream border-ink'
  return (
    <span className={`shrink-0 rounded-full border-2 px-3 py-1 text-sm font-extrabold ${tone}`}>
      {label}
    </span>
  )
}
