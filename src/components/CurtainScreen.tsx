import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { EyeOff, Flame, Play, Shield, X, Zap } from 'lucide-react'
import { activeTeam, teamDeckCount } from '../hooks/gameEngine.ts'
import { isFinalRound } from '../lib/allInBet.ts'
import { getContrastTextColor } from '../lib/teamTheme.ts'
import type { GameState } from '../types/game.ts'
import { AllInBetStage } from './AllInBetStage.tsx'
import { SoundToggle } from './SoundToggle.tsx'
import { TeamAvatar } from './TeamAvatar.tsx'

type CountdownStep = 3 | 2 | 1

const COUNTDOWN_META: Record<
  CountdownStep,
  { bg: string; fg: string; shadow: string; caption: string }
> = {
  3: { bg: '#F5BD4B', fg: '#142938', shadow: '#8F560E', caption: 'Get ready…' },
  2: { bg: '#E58335', fg: '#142938', shadow: '#7D3B10', caption: 'Almost time…' },
  1: { bg: '#2A7A4B', fg: '#F8F5EC', shadow: '#134227', caption: 'Go!' },
}

export function CurtainScreen({
  state,
  reduced,
  onReady,
  onPip,
  onGo,
  onEndGame,
  onToggleMuted,
  onDecideBet,
  onBetTick,
  onBetRevealLock,
  onBetAcceptFx,
}: {
  state: GameState
  reduced: boolean
  onReady: () => void
  onPip: (step: number) => void
  onGo: () => void
  onEndGame: () => void
  onToggleMuted: () => void
  onDecideBet: (accept: boolean) => void
  onBetTick: () => void
  onBetRevealLock: () => void
  onBetAcceptFx: () => void
}) {
  const team = activeTeam(state)
  const [counting, setCounting] = useState(false)
  const [step, setStep] = useState<CountdownStep>(3)
  const [reopenedBet, setReopenedBet] = useState(false)
  const readyBtnRef = useRef<HTMLButtonElement>(null)
  const hasPlayedTurns = state.completedTurns.length > 0
  const finalRound = isFinalRound(state.roundNumber, state.targetRounds)
  const bet = state.turnBet
  const showBetStage = !counting && bet !== null && (bet.status === 'pending' || reopenedBet)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return
      if (event.key === 'Escape' && counting) {
        event.preventDefault()
        setCounting(false)
        setStep(3)
        return
      }
      if (showBetStage) return
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
      if (event.target instanceof HTMLButtonElement && event.target !== readyBtnRef.current) return
      if (!counting && (event.code === 'Space' || event.key === 'Enter')) {
        event.preventDefault()
        setStep(3)
        setCounting(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [counting, showBetStage])

  const betAccepted = bet?.status === 'accepted'
  const spotlightColor = counting
    ? COUNTDOWN_META[step].bg
    : showBetStage || betAccepted
      ? '#C93834'
      : team.color
  const secondaryBeamColor = showBetStage || betAccepted ? '#F5BD4B' : spotlightColor
  const teamTextColor = getContrastTextColor(team.color)
  const ranked = [...state.teams].sort((a, b) => b.score - a.score)

  return (
    <section
      className="stage-grid relative flex h-full flex-col overflow-hidden text-cream"
      style={{
        backgroundImage: `
          radial-gradient(circle at 50% 42%, ${spotlightColor}38 0%, ${spotlightColor}14 36%, transparent 66%),
          radial-gradient(rgb(194 215 222 / 0.075) 1.25px, transparent 1.25px)
        `,
        backgroundSize: '100% 100%, 24px 24px',
      }}
    >
      {/* Subtle angled spotlight beams */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-12 left-[10%] h-[76vh] w-36 -rotate-12 blur-2xl ${
          reduced ? 'opacity-20' : showBetStage ? 'allin-spotlight' : 'theater-beam-pulse'
        }`}
        style={{ background: `linear-gradient(180deg, ${spotlightColor}55 0%, transparent 85%)` }}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-12 right-[10%] h-[76vh] w-36 rotate-12 blur-2xl ${
          reduced ? 'opacity-20' : showBetStage ? 'allin-spotlight-right' : 'theater-beam-pulse'
        }`}
        style={{ background: `linear-gradient(180deg, ${secondaryBeamColor}55 0%, transparent 85%)` }}
      />

      <div className="relative z-10 mx-auto flex h-full w-full max-w-xl flex-col px-5 pt-safe pb-safe">
        <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="justify-self-start">
            {!counting ? (
              <button
                type="button"
                onClick={onEndGame}
                className="tactile-btn tactile-btn-sm min-h-11 rounded-full border-2 border-cream/35 bg-ink/80 px-4 text-sm font-bold text-cream"
              >
                {hasPlayedTurns ? 'Finish Match' : 'Back'}
              </button>
            ) : null}
          </div>

          {finalRound ? (
            <span className="tactile-pill inline-flex items-center gap-1 justify-self-center whitespace-nowrap rounded-full border-2 border-amber bg-coral/90 px-3.5 py-1 font-display text-xs font-extrabold tracking-wider text-cream uppercase">
              <Zap aria-hidden size={12} strokeWidth={3} className="fill-amber text-amber" />
              Final · {state.roundNumber}/{state.targetRounds}
            </span>
          ) : (
            <span className="tactile-pill justify-self-center whitespace-nowrap rounded-full border-2 border-amber/70 bg-ink/85 px-3.5 py-1 font-display text-xs font-extrabold tracking-wider text-amber uppercase">
              Rd {state.roundNumber}/{state.targetRounds} · Turn {state.turnNumber}
            </span>
          )}

          <div className="justify-self-end">
            <SoundToggle muted={state.muted} tone="cream" onToggle={onToggleMuted} />
          </div>
        </header>

        {counting ? (
          <Countdown
            step={step}
            setStep={setStep}
            team={team}
            reduced={reduced}
            onDone={() => {
              onGo()
              onReady()
            }}
            onPip={onPip}
            onCancel={() => {
              setCounting(false)
              setStep(3)
            }}
          />
        ) : showBetStage && bet ? (
          <AllInBetStage
            team={team}
            offer={bet.offer}
            reduced={reduced}
            onTick={onBetTick}
            onRevealLock={onBetRevealLock}
            onAccept={() => {
              onBetAcceptFx()
              onDecideBet(true)
              setReopenedBet(false)
            }}
            onDecline={() => {
              onDecideBet(false)
              setReopenedBet(false)
            }}
          />
        ) : (
          <>
            <div className="flex flex-1 flex-col items-center justify-center text-center">
              <motion.div
                initial={reduced ? false : { opacity: 0, scale: 0.92, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 360, damping: 24 }}
                className="flex w-full flex-col items-center"
              >
                {/* Floating Team Crest Medallion */}
                <div className="relative flex items-center justify-center">
                  <div
                    aria-hidden="true"
                    className="absolute -inset-6 rounded-full opacity-35 blur-xl"
                    style={{ backgroundColor: team.color }}
                  />
                  <TeamAvatar
                    team={team}
                    size="xl"
                    className={`shadow-[0_8px_0_var(--ink-shadow)] ${reduced ? '' : 'stage-float'}`}
                  />
                </div>

                <h1 className="mt-6 font-display text-4xl leading-tight font-extrabold tracking-[-0.04em] text-balance text-cream drop-shadow-[0_4px_0_var(--ink-shadow)] sm:text-5xl">
                  {team.name} is up
                </h1>
                <p className="mt-2 text-xl font-medium text-cream/80">
                  Actor, grab the phone.
                </p>

                <div className="mt-4 inline-flex flex-wrap items-center justify-center gap-2">
                  <span className="tactile-pill rounded-full border-2 border-ink bg-amber px-4 py-1 font-display text-sm font-extrabold text-ink">
                    {state.deck.length} {state.deck.length === 1 ? 'card' : 'cards'} in deck
                  </span>
                  {betAccepted && bet ? (
                    <span className="allin-seal-pulse inline-flex items-center gap-1.5 rounded-full border-2 border-amber bg-coral px-3.5 py-1 font-display text-xs font-extrabold tracking-wider text-cream uppercase">
                      <Flame aria-hidden size={13} strokeWidth={2.75} className="fill-amber text-amber" />
                      All In: {bet.offer.kind === 'points' ? `${bet.offer.target}+ pts` : `${bet.offer.target}× streak`}
                    </span>
                  ) : null}
                </div>

                {betAccepted ? (
                  <button
                    type="button"
                    onClick={() => onDecideBet(false)}
                    className="mt-2 inline-flex items-center gap-1 rounded-full border border-cream/25 bg-ink/70 px-3 py-1 text-xs font-semibold text-cream/80 hover:bg-ink-surface"
                  >
                    <Shield aria-hidden size={12} strokeWidth={2.5} />
                    Switch to Safe (1×)
                  </button>
                ) : bet && bet.status === 'declined' ? (
                  <button
                    type="button"
                    onClick={() => setReopenedBet(true)}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-full border-2 border-amber/70 bg-coral/25 px-3.5 py-1 text-xs font-extrabold text-amber hover:bg-coral/40"
                  >
                    <Flame aria-hidden size={13} strokeWidth={2.75} />
                    Want to risk it? Open All in or Die
                  </button>
                ) : null}

                <ul className="mt-5 w-full max-w-sm space-y-2 rounded-3xl border-2 border-frost/25 bg-ink-surface/75 p-3.5 text-left backdrop-blur-sm">
                  {ranked.map((entry, idx) => {
                    const isUp = entry.id === team.id
                    const cardsLeft = teamDeckCount(state, entry.id)
                    return (
                      <li
                        key={entry.id}
                        className={`flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2 ${
                          isUp ? 'border-2 border-cream/40 bg-cream/12' : 'bg-cream/5'
                        }`}
                      >
                        <span className="inline-flex min-w-0 items-center gap-2.5">
                          <TeamAvatar team={entry} size="xs" />
                          <span className="min-w-0">
                            <span className="inline-flex max-w-full items-center gap-2">
                              <span
                                className={`truncate text-lg ${isUp ? 'font-extrabold text-cream' : 'font-medium text-cream/80'}`}
                              >
                                {entry.name}
                              </span>
                              {idx === 0 && entry.score > 0 ? (
                                <span className="rounded-full bg-amber px-2 py-0.5 text-[10px] font-extrabold text-ink uppercase">
                                  Lead
                                </span>
                              ) : null}
                            </span>
                            <span className="block text-xs font-semibold text-cream/55">
                              {cardsLeft} {cardsLeft === 1 ? 'card' : 'cards'} left
                            </span>
                          </span>
                        </span>
                        <span className="font-display text-2xl font-extrabold tabular-nums">
                          {entry.score}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </motion.div>
            </div>

            <footer className="flex flex-col items-center gap-3">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-cream/20 bg-ink/70 px-3.5 py-1 text-xs font-bold tracking-wider text-cream/80 uppercase">
                <EyeOff aria-hidden size={13} strokeWidth={2.5} />
                <span>Guessers look away — word hidden</span>
              </div>
              <button
                ref={readyBtnRef}
                type="button"
                onClick={() => {
                  setStep(3)
                  setCounting(true)
                }}
                className={`tactile-btn inline-flex h-16 w-full items-center justify-center gap-3 rounded-full border-[3px] font-display text-2xl font-extrabold ${
                  betAccepted ? 'allin-shimmer border-amber' : 'border-ink'
                }`}
                style={{
                  backgroundColor: betAccepted ? '#C93834' : team.color,
                  color: betAccepted ? '#F8F5EC' : teamTextColor,
                  ['--btn-shadow' as string]: betAccepted ? 'var(--crimson-shadow)' : 'var(--ink-shadow)',
                }}
              >
                <span className="grid h-10 w-10 place-items-center rounded-full border-2 border-ink bg-cream">
                  {betAccepted ? (
                    <Flame aria-hidden size={18} strokeWidth={2.75} className="fill-coral text-coral" />
                  ) : (
                    <Play aria-hidden size={18} strokeWidth={2.75} className="ml-0.5 fill-ink text-ink" />
                  )}
                </span>
                <span>{betAccepted ? "I'm Ready · ALL IN!" : "I'm Ready"}</span>
              </button>
              <p className="hidden text-xs font-semibold text-cream/55 sm:block">
                Press <kbd className="rounded border border-cream/25 bg-cream/10 px-1.5 py-0.5 font-mono text-[11px]">Space</kbd> or{' '}
                <kbd className="rounded border border-cream/25 bg-cream/10 px-1.5 py-0.5 font-mono text-[11px]">Enter</kbd> to start
              </p>
            </footer>
          </>
        )}
      </div>
    </section>
  )
}

function Countdown({
  step,
  setStep,
  team,
  reduced,
  onDone,
  onPip,
  onCancel,
}: {
  step: CountdownStep
  setStep: (s: CountdownStep) => void
  team: { name: string; color: string; avatar?: string }
  reduced: boolean
  onDone: () => void
  onPip: (step: number) => void
  onCancel: () => void
}) {
  const onDoneRef = useRef(onDone)
  const onPipRef = useRef(onPip)
  useEffect(() => {
    onDoneRef.current = onDone
    onPipRef.current = onPip
  }, [onDone, onPip])

  useEffect(() => {
    onPipRef.current(step)
    let alive = true
    const id = window.setTimeout(() => {
      if (!alive) return
      if (step <= 1) onDoneRef.current()
      else setStep((step - 1) as CountdownStep)
    }, 740)
    return () => {
      alive = false
      window.clearTimeout(id)
    }
  }, [setStep, step])

  const meta = COUNTDOWN_META[step]

  return (
    <div className="flex flex-1 flex-col items-center justify-between py-6">
      <div className="flex flex-1 flex-col items-center justify-center gap-5">
        <span
          className="tactile-pill inline-flex items-center gap-2 rounded-full border-2 border-ink px-3.5 py-1 font-display text-sm font-extrabold"
          style={{ backgroundColor: team.color, color: getContrastTextColor(team.color) }}
        >
          <TeamAvatar team={team} size="xs" />
          <span>{team.name}</span>
        </span>

        <div className="relative grid h-40 w-40 place-items-center sm:h-48 sm:w-48">
          {!reduced ? (
            <span
              key={`ripple-${step}`}
              aria-hidden="true"
              className="countdown-ripple"
              style={{ color: meta.bg }}
            />
          ) : null}

          <motion.p
            key={step}
            aria-live="assertive"
            initial={reduced ? { opacity: 1 } : { scale: 0.86, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 460, damping: 20 }}
            className="relative grid h-full w-full place-items-center rounded-full border-[5px] border-ink font-display text-7xl leading-none font-extrabold sm:text-8xl"
            style={{
              backgroundColor: meta.bg,
              color: meta.fg,
              boxShadow: `0 10px 0 ${meta.shadow}, 0 0 64px ${meta.bg}88`,
            }}
          >
            {step}
          </motion.p>
        </div>

        <p className="rounded-full border-2 border-cream/25 bg-ink/80 px-5 py-1.5 font-display text-sm font-extrabold tracking-widest text-cream uppercase sm:text-base">
          {meta.caption}
        </p>
      </div>

      <button
        type="button"
        onClick={onCancel}
        className="tactile-btn tactile-btn-sm inline-flex h-12 items-center gap-2 rounded-full border-2 border-cream/35 bg-ink/80 px-6 font-display text-base font-extrabold text-cream"
      >
        <X aria-hidden size={18} strokeWidth={2.75} />
        <span>Cancel</span>
      </button>
    </div>
  )
}
