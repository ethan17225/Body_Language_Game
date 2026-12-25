import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { Flame, RotateCcw, Sparkles, TreePine, X } from 'lucide-react'
import { getEligiblePlayers, getWrappedGifts } from '../../hooks/giftEngine.ts'
import { getContrastTextColor } from '../../lib/teamTheme.ts'
import type { GiftGameState, GiftPickerMode, GiftPlayer } from '../../types/gifts.ts'
import { SoundToggle } from '../SoundToggle.tsx'
import { TeamAvatar } from '../TeamAvatar.tsx'

function describeArcWedge(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number,
): string {
  const rad = (d: number) => ((d - 90) * Math.PI) / 180
  const x1 = cx + r * Math.cos(rad(startDeg))
  const y1 = cy + r * Math.sin(rad(startDeg))
  const x2 = cx + r * Math.cos(rad(endDeg))
  const y2 = cy + r * Math.sin(rad(endDeg))
  const largeArc = endDeg - startDeg > 180 ? 1 : 0
  return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`
}

export function GiftPlayerPickerScreen({
  state,
  muted,
  reduced,
  onSetMode,
  onSelectPlayer,
  onEndEarly,
  onWheelTick,
  onPotatoTick,
  onPotatoBell,
  onToggleMuted,
}: {
  state: GiftGameState
  muted: boolean
  reduced: boolean
  onSetMode: (mode: GiftPickerMode) => void
  onSelectPlayer: (playerId: string) => void
  onEndEarly: () => void
  onWheelTick: () => void
  onPotatoTick: (urgent: boolean) => void
  onPotatoBell: () => void
  onToggleMuted: () => void
}) {
  const eligible = useMemo(() => getEligiblePlayers(state), [state])
  const wrappedLeft = useMemo(() => getWrappedGifts(state).length, [state])

  const overridePlayer: GiftPlayer | null = state.nextPlayerOverrideId
    ? (state.players.find((p) => p.id === state.nextPlayerOverrideId) ?? null)
    : null

  // Wheel state
  const [rotation, setRotation] = useState(0)
  const [spinning, setSpinning] = useState(false)
  const [winner, setWinner] = useState<GiftPlayer | null>(null)
  const rafRef = useRef<number | null>(null)
  const lastWedgeRef = useRef(-1)
  const mountedRef = useRef(true)

  // Hot-potato state
  const [potatoPhase, setPotatoPhase] = useState<'idle' | 'running' | 'rang'>('idle')
  const [pulseSpeed, setPulseSpeed] = useState<'slow' | 'fast' | 'urgent'>('slow')
  const potatoTimerRef = useRef<number | null>(null)

  const callbacksRef = useRef({ onWheelTick, onPotatoTick, onPotatoBell })
  useEffect(() => {
    callbacksRef.current = { onWheelTick, onPotatoTick, onPotatoBell }
  }, [onWheelTick, onPotatoTick, onPotatoBell])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
      if (potatoTimerRef.current !== null) window.clearTimeout(potatoTimerRef.current)
    }
  }, [])

  // Reset local picker state when turn changes
  useEffect(() => {
    setWinner(null)
    setSpinning(false)
    setPotatoPhase('idle')
    setPulseSpeed('slow')
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    if (potatoTimerRef.current !== null) {
      window.clearTimeout(potatoTimerRef.current)
      potatoTimerRef.current = null
    }
  }, [state.turnNumber, state.pickerMode])

  const sliceAngle = 360 / Math.max(1, eligible.length)

  const spinWheel = () => {
    if (spinning || eligible.length === 0) return
    const targetIdx = Math.floor(Math.random() * eligible.length)
    const chosen = eligible[targetIdx]!

    if (reduced || eligible.length === 1) {
      setWinner(chosen)
      callbacksRef.current.onPotatoBell()
      return
    }

    setWinner(null)
    setSpinning(true)

    const startRot = rotation
    const wedgeCenter = targetIdx * sliceAngle + sliceAngle / 2
    const desiredMod = (360 - wedgeCenter) % 360
    const currentMod = ((startRot % 360) + 360) % 360
    const deltaMod = (desiredMod - currentMod + 360) % 360
    const extraSpins = (5 + Math.floor(Math.random() * 2)) * 360
    const endRot = startRot + extraSpins + deltaMod

    const duration = 3600
    const startTime = performance.now()
    lastWedgeRef.current = Math.floor(((360 - (startRot % 360)) % 360) / sliceAngle)

    const tick = (now: number) => {
      if (!mountedRef.current) return
      const elapsed = now - startTime
      const t = Math.min(1, elapsed / duration)
      // Cubic ease-out with dramatic tail
      const eased = 1 - Math.pow(1 - t, 3.2)
      const currentRot = startRot + (endRot - startRot) * eased
      setRotation(currentRot)

      const pointerAngle = ((360 - (currentRot % 360)) % 360 + 360) % 360
      const wedgeIdx = Math.floor(pointerAngle / sliceAngle)
      if (wedgeIdx !== lastWedgeRef.current) {
        lastWedgeRef.current = wedgeIdx
        callbacksRef.current.onWheelTick()
      }

      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick)
      } else {
        rafRef.current = null
        setSpinning(false)
        setWinner(chosen)
        callbacksRef.current.onPotatoBell()
      }
    }

    rafRef.current = requestAnimationFrame(tick)
  }

  const startHotPotato = () => {
    if (potatoPhase === 'running') return
    setPotatoPhase('running')
    setPulseSpeed('slow')

    const totalMs = 8000 + Math.random() * 9000
    const endAt = performance.now() + totalMs

    const step = () => {
      if (!mountedRef.current) return
      const remaining = endAt - performance.now()
      if (remaining <= 0) {
        potatoTimerRef.current = null
        setPotatoPhase('rang')
        callbacksRef.current.onPotatoBell()
        return
      }
      const progress = 1 - remaining / totalMs
      const urgent = remaining < 3000
      setPulseSpeed(urgent ? 'urgent' : progress > 0.45 ? 'fast' : 'slow')
      callbacksRef.current.onPotatoTick(urgent)
      const interval = Math.max(150, 560 - progress * 410)
      potatoTimerRef.current = window.setTimeout(step, interval)
    }

    step()
  }

  const wheelPegs = useMemo(() => {
    return Array.from({ length: Math.max(8, eligible.length) }, (_, i) => {
      const deg = (i * 360) / Math.max(8, eligible.length)
      const rad = ((deg - 90) * Math.PI) / 180
      return {
        x: 150 + 138 * Math.cos(rad),
        y: 150 + 138 * Math.sin(rad),
      }
    })
  }, [eligible.length])

  return (
    <section
      className="stage-grid flex h-full flex-col text-cream"
      style={{
        backgroundImage: `
          radial-gradient(ellipse at 50% 24%, rgb(245 189 75 / 0.16) 0%, transparent 56%),
          radial-gradient(rgb(194 215 222 / 0.075) 1.25px, transparent 1.25px)
        `,
        backgroundSize: '100% 100%, 24px 24px',
      }}
    >
      <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col px-5 pt-safe pb-safe">
        {/* Top bar */}
        <header className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            aria-label="End gift draw"
            onClick={onEndEarly}
            className="tactile-btn tactile-btn-sm inline-flex h-11 items-center gap-1.5 rounded-xl border-2 border-frost/30 bg-ink-surface/85 px-3 text-xs font-extrabold text-cream"
          >
            <X aria-hidden size={15} strokeWidth={2.75} />
            <span>End</span>
          </button>

          <span className="tactile-pill inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-cream px-3 py-1 font-display text-xs font-extrabold text-ink tabular-nums">
            <span>Round {state.roundNumber}</span>
            <span aria-hidden>·</span>
            <span>{wrappedLeft} left</span>
          </span>

          <SoundToggle muted={muted} tone="cream" onToggle={onToggleMuted} />
        </header>

        {overridePlayer ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-amber bg-amber/20 px-4 py-1 font-display text-xs font-extrabold tracking-wider text-amber uppercase">
              <Sparkles aria-hidden size={14} strokeWidth={2.75} />
              <span>Santa&apos;s Choice</span>
            </span>
            <TeamAvatar
              team={overridePlayer}
              size="xl"
              className="shadow-[0_10px_0_var(--ink-shadow)]"
            />
            <div>
              <h1 className="font-display text-4xl font-extrabold text-cream drop-shadow-[0_4px_0_var(--ink-shadow)] sm:text-5xl">
                {overridePlayer.name}
              </h1>
              <p className="mt-1 text-sm font-semibold text-frost/85">
                Hand the phone over — you&apos;re picking next!
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectPlayer(overridePlayer.id)}
              className="tactile-btn inline-flex h-16 w-full max-w-xs items-center justify-center gap-2.5 rounded-2xl border-[3px] border-ink bg-emerald font-display text-2xl font-extrabold text-cream"
              style={{ ['--btn-shadow' as string]: 'var(--emerald-shadow)' }}
            >
              <TreePine aria-hidden size={24} strokeWidth={2.5} />
              <span>Go to the Tree!</span>
            </button>
          </div>
        ) : (
          <>
            {/* Mode Switcher */}
            <div className="mt-4">
              <div className="tactile-pill mx-auto flex max-w-xs gap-1 rounded-full border-2 border-frost/30 bg-ink-surface/90 p-1">
                {(
                  [
                    { id: 'spin', label: 'Spin Wheel', icon: '🎡' },
                    { id: 'hot-potato', label: 'Hot Potato', icon: '🔥' },
                  ] as const
                ).map((mode) => {
                  const selected = state.pickerMode === mode.id
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      disabled={spinning || potatoPhase === 'running'}
                      aria-pressed={selected}
                      onClick={() => onSetMode(mode.id)}
                      className={`relative min-h-10 flex-1 rounded-full px-3 font-display text-sm font-extrabold ${
                        selected ? 'text-ink' : 'text-cream/80'
                      }`}
                    >
                      {selected ? (
                        <motion.span
                          layoutId="giftPickerModePill"
                          className="absolute inset-0 rounded-full border-2 border-ink bg-amber"
                          transition={
                            reduced
                              ? { duration: 0 }
                              : { type: 'spring', stiffness: 460, damping: 30 }
                          }
                        />
                      ) : null}
                      <span className="relative z-10 inline-flex items-center justify-center gap-1.5">
                        <span aria-hidden>{mode.icon}</span>
                        <span>{mode.label}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
              <h1 className="mt-3 text-center font-display text-3xl font-extrabold tracking-[-0.03em] text-cream drop-shadow-[0_3px_0_var(--ink-shadow)]">
                Who picks next?
              </h1>
            </div>

            {state.pickerMode === 'spin' ? (
              <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 py-3">
                {/* Wheel container */}
                <div className="relative aspect-square w-[min(78vw,310px)]">
                  {/* Top Crimson Pointer */}
                  <div
                    aria-hidden="true"
                    className="absolute -top-3 left-1/2 z-20 -translate-x-1/2"
                  >
                    <div className="h-0 w-0 border-r-[14px] border-l-[14px] border-t-[26px] border-r-transparent border-l-transparent border-t-coral drop-shadow-[0_3px_0_#0A1620]" />
                  </div>

                  <svg
                    viewBox="0 0 300 300"
                    className="h-full w-full drop-shadow-[0_8px_0_#0A1620]"
                    style={{
                      transform: `rotate(${rotation}deg)`,
                      transformOrigin: '50% 50%',
                      willChange: spinning ? 'transform' : 'auto',
                    }}
                  >
                    {/* Outer rim */}
                    <circle
                      cx="150"
                      cy="150"
                      r="146"
                      fill="#1E3A4E"
                      stroke="#142938"
                      strokeWidth="6"
                    />
                    {eligible.length === 1 ? (
                      <circle
                        cx="150"
                        cy="150"
                        r="130"
                        fill={eligible[0]!.color}
                        stroke="#142938"
                        strokeWidth="4"
                      />
                    ) : (
                      eligible.map((player, i) => {
                        const start = i * sliceAngle
                        const end = start + sliceAngle
                        const mid = start + sliceAngle / 2
                        const rad = ((mid - 90) * Math.PI) / 180
                        const labelR = 84
                        const tx = 150 + labelR * Math.cos(rad)
                        const ty = 150 + labelR * Math.sin(rad)
                        const labelColor = getContrastTextColor(player.color)
                        const shortName =
                          player.name.length > 10 ? `${player.name.slice(0, 9)}…` : player.name
                        return (
                          <g key={player.id}>
                            <path
                              d={describeArcWedge(150, 150, 130, start, end)}
                              fill={player.color}
                              stroke="#142938"
                              strokeWidth="3.5"
                            />
                            <text
                              x={tx}
                              y={ty}
                              fill={labelColor}
                              fontSize={eligible.length > 10 ? '11' : eligible.length > 6 ? '13' : '15'}
                              fontWeight="800"
                              fontFamily="Bricolage Grotesque, Avenir Next, sans-serif"
                              textAnchor="middle"
                              dominantBaseline="middle"
                              transform={`rotate(${mid}, ${tx}, ${ty})`}
                            >
                              {shortName}
                            </text>
                          </g>
                        )
                      })
                    )}

                    {/* Rim brass pegs */}
                    {wheelPegs.map((peg, idx) => (
                      <circle
                        key={idx}
                        cx={peg.x}
                        cy={peg.y}
                        r="4"
                        fill="#F5BD4B"
                        stroke="#142938"
                        strokeWidth="2"
                      />
                    ))}

                    {/* Center hub */}
                    <circle
                      cx="150"
                      cy="150"
                      r="26"
                      fill="#F8F5EC"
                      stroke="#142938"
                      strokeWidth="5"
                    />
                    <text
                      x="150"
                      y="152"
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fontSize="22"
                    >
                      🎁
                    </text>
                  </svg>
                </div>

                {/* Result / Action */}
                {winner ? (
                  <motion.div
                    initial={reduced ? false : { opacity: 0, scale: 0.9, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    transition={
                      reduced ? { duration: 0 } : { type: 'spring', stiffness: 400, damping: 24 }
                    }
                    className="w-full space-y-3"
                  >
                    <div className="flex items-center justify-center gap-3 rounded-2xl border-[2.5px] border-ink bg-cream px-4 py-3 text-ink shadow-[0_5px_0_var(--ink-shadow)]">
                      <TeamAvatar team={winner} size="md" />
                      <div className="min-w-0 text-left">
                        <p className="text-[11px] font-extrabold tracking-wider text-coral uppercase">
                          It&apos;s your turn!
                        </p>
                        <p className="truncate font-display text-2xl leading-tight font-extrabold">
                          {winner.name}
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2.5">
                      <button
                        type="button"
                        onClick={spinWheel}
                        className="tactile-btn tactile-btn-sm inline-flex h-14 items-center justify-center gap-1.5 rounded-2xl border-2 border-frost/35 bg-ink-surface font-display text-sm font-extrabold text-cream"
                      >
                        <RotateCcw aria-hidden size={16} strokeWidth={2.75} />
                        <span>Re-spin</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectPlayer(winner.id)}
                        className="tactile-btn col-span-2 inline-flex h-14 items-center justify-center gap-2 rounded-2xl border-[3px] border-ink bg-emerald font-display text-lg font-extrabold text-cream"
                        style={{ ['--btn-shadow' as string]: 'var(--emerald-shadow)' }}
                      >
                        <TreePine aria-hidden size={20} strokeWidth={2.5} />
                        <span>Pick a Gift!</span>
                      </button>
                    </div>
                  </motion.div>
                ) : (
                  <button
                    type="button"
                    disabled={spinning}
                    onClick={spinWheel}
                    className="tactile-btn inline-flex h-16 w-full max-w-xs items-center justify-center gap-2.5 rounded-2xl border-[3px] border-ink bg-coral font-display text-2xl font-extrabold text-cream"
                    style={{ ['--btn-shadow' as string]: 'var(--crimson-shadow)' }}
                  >
                    <Sparkles aria-hidden size={22} strokeWidth={2.75} />
                    <span>{spinning ? 'Spinning…' : 'Spin the Wheel!'}</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="stage-scroll flex min-h-0 flex-1 flex-col items-center justify-center gap-5 overflow-y-auto py-3">
                {potatoPhase !== 'rang' ? (
                  <>
                    <motion.div
                      animate={
                        potatoPhase === 'running' && !reduced
                          ? {
                              scale:
                                pulseSpeed === 'urgent'
                                  ? [1, 1.14, 1]
                                  : pulseSpeed === 'fast'
                                    ? [1, 1.09, 1]
                                    : [1, 1.05, 1],
                            }
                          : { scale: 1 }
                      }
                      transition={
                        potatoPhase === 'running'
                          ? {
                              repeat: Infinity,
                              duration:
                                pulseSpeed === 'urgent'
                                  ? 0.28
                                  : pulseSpeed === 'fast'
                                    ? 0.45
                                    : 0.75,
                            }
                          : { duration: 0.2 }
                      }
                      className={`grid h-44 w-44 place-items-center rounded-full border-[4px] border-ink text-7xl shadow-[0_10px_0_var(--ink-shadow)] ${
                        potatoPhase === 'running'
                          ? pulseSpeed === 'urgent'
                            ? 'bg-coral'
                            : 'bg-amber'
                          : 'bg-ink-surface'
                      }`}
                    >
                      <span aria-hidden>{potatoPhase === 'running' ? '🔥' : '🔔'}</span>
                    </motion.div>

                    <p className="max-w-xs text-center text-sm font-semibold text-frost/90">
                      {potatoPhase === 'running'
                        ? 'Keep passing the phone around the circle! Whoever holds it when the bell rings picks a gift.'
                        : 'Pass the phone to ticking music until a surprise sleigh bell rings!'}
                    </p>

                    <button
                      type="button"
                      disabled={potatoPhase === 'running'}
                      onClick={startHotPotato}
                      className="tactile-btn inline-flex h-16 w-full max-w-xs items-center justify-center gap-2.5 rounded-2xl border-[3px] border-ink bg-coral font-display text-2xl font-extrabold text-cream"
                      style={{ ['--btn-shadow' as string]: 'var(--crimson-shadow)' }}
                    >
                      <Flame aria-hidden size={22} strokeWidth={2.75} />
                      <span>{potatoPhase === 'running' ? 'Pass! Pass! Pass!' : 'Start Hot Potato!'}</span>
                    </button>
                  </>
                ) : (
                  <div className="w-full space-y-4">
                    <div className="rounded-2xl border-[2.5px] border-amber bg-amber/15 px-4 py-3 text-center">
                      <p className="font-display text-2xl font-extrabold text-amber">
                        🔔 DING! Who&apos;s holding it?
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-cream/85">
                        Tap the friend holding the phone to visit the tree.
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      {eligible.map((player) => (
                        <button
                          key={player.id}
                          type="button"
                          onClick={() => onSelectPlayer(player.id)}
                          className="tactile-btn tactile-btn-sm flex min-h-14 items-center gap-2.5 rounded-2xl border-2 border-ink bg-cream px-3 py-2 text-left text-ink"
                        >
                          <TeamAvatar team={player} size="sm" />
                          <span className="truncate font-display text-base font-extrabold">
                            {player.name}
                          </span>
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={startHotPotato}
                      className="tactile-btn tactile-btn-sm inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border-2 border-frost/30 bg-ink-surface font-display text-sm font-extrabold text-cream"
                    >
                      <RotateCcw aria-hidden size={14} strokeWidth={2.75} />
                      <span>Pass again</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}
