import { useCallback, useEffect, useMemo, useRef } from 'react'

const NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5]

function blip(
  ctx: AudioContext,
  freq: number,
  when: number,
  duration: number,
  gainValue: number,
  type: OscillatorType,
) {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, when)
  gain.gain.setValueAtTime(gainValue, when)
  gain.gain.exponentialRampToValueAtTime(0.0001, when + duration)
  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start(when)
  osc.stop(when + duration + 0.02)
}

export function useSoundEffects(muted: boolean) {
  const mutedRef = useRef(muted)
  const ctxRef = useRef<AudioContext | null>(null)
  useEffect(() => {
    mutedRef.current = muted
  }, [muted])

  const unlock = useCallback(() => {
    if (!ctxRef.current) ctxRef.current = new AudioContext()
    if (ctxRef.current.state === 'suspended') void ctxRef.current.resume()
  }, [])

  const withCtx = useCallback((play: (ctx: AudioContext, now: number) => void) => {
    if (mutedRef.current) return
    const ctx = ctxRef.current
    if (!ctx || ctx.state !== 'running') return
    try {
      play(ctx, ctx.currentTime)
    } catch {
      // A failed oscillator should not eat the guess.
    }
  }, [])

  return useMemo(
    () => ({
      unlock,
      pip() {
        withCtx((ctx, now) => blip(ctx, 880, now, 0.07, 0.05, 'sine'))
      },
      chime(streak: number) {
        withCtx((ctx, now) => {
          const count = Math.min(Math.max(streak, 1), NOTES.length)
          for (let index = 0; index < count; index += 1) {
            const freq = NOTES[index]
            if (freq === undefined) continue
            blip(ctx, freq, now + index * 0.07, 0.11, 0.05, 'sine')
          }
        })
      },
      whoosh() {
        withCtx((ctx, now) => {
          const osc = ctx.createOscillator()
          const gain = ctx.createGain()
          osc.type = 'sine'
          osc.frequency.setValueAtTime(480, now)
          osc.frequency.exponentialRampToValueAtTime(120, now + 0.22)
          gain.gain.setValueAtTime(0.045, now)
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24)
          osc.connect(gain)
          gain.connect(ctx.destination)
          osc.start(now)
          osc.stop(now + 0.26)
        })
      },
      tick() {
        withCtx((ctx, now) => blip(ctx, 340, now, 0.03, 0.03, 'triangle'))
      },
      buzzer() {
        withCtx((ctx, now) => {
          for (const freq of [155, 196]) {
            const osc = ctx.createOscillator()
            const gain = ctx.createGain()
            osc.type = 'sawtooth'
            osc.frequency.setValueAtTime(freq, now)
            gain.gain.setValueAtTime(0.03, now)
            gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.4)
            osc.connect(gain)
            gain.connect(ctx.destination)
            osc.start(now)
            osc.stop(now + 0.42)
          }
        })
      },
      playSweepFanfare() {
        withCtx((ctx, now) => {
          const chord = [523.25, 659.25, 783.99]
          chord.forEach((freq, index) => {
            blip(ctx, freq, now + index * 0.14, 0.32, 0.07, 'triangle')
          })
        })
      },
    }),
    [unlock, withCtx],
  )
}
