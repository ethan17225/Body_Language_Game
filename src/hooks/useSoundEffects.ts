import { useCallback, useEffect, useMemo, useRef } from 'react'

const PENTATONIC_LADDER = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0, // A5
  1046.5, // C6
  1174.66, // D6
  1318.51, // E6
] as const

const SEMITONE_RATIO = Math.pow(2, 1 / 12)
const FIFTH_RATIO = Math.pow(2, 7 / 12)

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function getAudioContextCtor(): (new () => AudioContext) | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as {
    AudioContext?: new () => AudioContext
    webkitAudioContext?: new () => AudioContext
  }
  return w.AudioContext ?? w.webkitAudioContext ?? null
}

function createNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
  try {
    const length = Math.max(1, Math.floor(ctx.sampleRate * 0.5))
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1
    }
    return buffer
  } catch {
    return null
  }
}

function scheduleTone(
  ctx: AudioContext,
  out: AudioNode,
  type: OscillatorType,
  startFreq: number,
  endFreq: number | null,
  startTime: number,
  duration: number,
  peakGain: number,
  attack = 0.004,
): void {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(Math.max(20, startFreq), startTime)
  if (endFreq !== null && endFreq !== startFreq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration)
  }

  const safePeak = Math.max(0.0005, peakGain)
  gain.gain.setValueAtTime(0.0001, startTime)
  gain.gain.linearRampToValueAtTime(safePeak, startTime + Math.min(attack, duration * 0.4))
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration)

  osc.connect(gain)
  gain.connect(out)
  osc.start(startTime)
  osc.stop(startTime + duration + 0.02)
}

function scheduleNoiseBurst(
  ctx: AudioContext,
  out: AudioNode,
  noiseBuffer: AudioBuffer | null,
  filterType: BiquadFilterType,
  filterFreq: number,
  q: number,
  startTime: number,
  duration: number,
  peakGain: number,
): void {
  if (!noiseBuffer) return
  const src = ctx.createBufferSource()
  src.buffer = noiseBuffer

  const filter = ctx.createBiquadFilter()
  filter.type = filterType
  filter.frequency.setValueAtTime(Math.max(40, filterFreq), startTime)
  filter.Q.value = q

  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, startTime)
  gain.gain.linearRampToValueAtTime(Math.max(0.0005, peakGain), startTime + 0.004)
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration)

  src.connect(filter)
  filter.connect(gain)
  gain.connect(out)
  src.start(startTime)
  src.stop(startTime + duration + 0.02)
}

export function useSoundEffects(muted: boolean) {
  const mutedRef = useRef(muted)
  const ctxRef = useRef<AudioContext | null>(null)
  const masterRef = useRef<GainNode | null>(null)
  const noiseRef = useRef<AudioBuffer | null>(null)
  const unlockedRef = useRef(false)

  useEffect(() => {
    mutedRef.current = muted
    const master = masterRef.current
    const ctx = ctxRef.current
    if (!master || !ctx) return
    const target = muted ? 0 : 0.72
    const now = ctx.currentTime
    try {
      master.gain.cancelScheduledValues(now)
      master.gain.setValueAtTime(master.gain.value, now)
      master.gain.linearRampToValueAtTime(target, now + 0.015)
    } catch {
      master.gain.value = target
    }
  }, [muted])

  const ensureGraph = useCallback((): AudioContext | null => {
    if (ctxRef.current) return ctxRef.current
    const Ctor = getAudioContextCtor()
    if (!Ctor) return null
    try {
      const ctx = new Ctor()
      const master = ctx.createGain()
      const compressor = ctx.createDynamicsCompressor()
      compressor.threshold.value = -12
      compressor.ratio.value = 8
      compressor.knee.value = 12
      compressor.attack.value = 0.003
      compressor.release.value = 0.15

      master.gain.value = mutedRef.current ? 0 : 0.72
      master.connect(compressor)
      compressor.connect(ctx.destination)

      ctxRef.current = ctx
      masterRef.current = master
      noiseRef.current = createNoiseBuffer(ctx)
      return ctx
    } catch {
      return null
    }
  }, [])

  const unlock = useCallback(() => {
    const ctx = ensureGraph()
    if (!ctx) return
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // Ignore autoplay rejections; next user gesture retries.
      })
    }
    if (!unlockedRef.current) {
      try {
        const silent = ctx.createBuffer(1, 1, ctx.sampleRate || 44100)
        const src = ctx.createBufferSource()
        src.buffer = silent
        src.connect(ctx.destination)
        src.start(0)
      } catch {
        // Ignore warmup failures.
      }
      unlockedRef.current = true
    }
  }, [ensureGraph])

  const withOutput = useCallback(
    (play: (ctx: AudioContext, out: GainNode, noise: AudioBuffer | null, now: number) => void) => {
      if (mutedRef.current) return
      const ctx = ensureGraph()
      const out = masterRef.current
      if (!ctx || !out) return
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {})
      }
      try {
        play(ctx, out, noiseRef.current, ctx.currentTime)
      } catch {
        // A failed synth node must never block gameplay.
      }
    },
    [ensureGraph],
  )

  return useMemo(
    () => ({
      unlock,
      tap() {
        withOutput((ctx, out, _noise, now) => {
          scheduleTone(ctx, out, 'sine', 680, 420, now, 0.035, 0.2, 0.002)
          scheduleTone(ctx, out, 'triangle', 680, 420, now, 0.03, 0.08, 0.002)
        })
      },
      pip(step = 3) {
        withOutput((ctx, out, _noise, now) => {
          const clamped = Math.max(1, Math.min(3, Math.round(step)))
          const freqMap: Record<number, number> = {
            3: 440.0,
            2: 523.25,
            1: 659.25,
          }
          const freq = freqMap[clamped] ?? 440.0
          scheduleTone(ctx, out, 'triangle', freq, freq * 1.04, now, 0.14, 0.26, 0.003)
          scheduleTone(ctx, out, 'sine', freq * 2, freq * 1.92, now, 0.08, 0.1, 0.002)
        })
      },
      go() {
        withOutput((ctx, out, noise, now) => {
          scheduleNoiseBurst(ctx, out, noise, 'bandpass', 1800, 1.3, now, 0.1, 0.24)
          scheduleTone(ctx, out, 'triangle', 783.99, 1046.5, now + 0.01, 0.16, 0.28, 0.004)
          scheduleTone(ctx, out, 'sine', 1318.51, 1318.51, now + 0.055, 0.24, 0.2, 0.004)
        })
      },
      chime(streak: number) {
        withOutput((ctx, out, noise, now) => {
          const index = clamp(Math.floor(streak) - 1, 0, PENTATONIC_LADDER.length - 1)
          const root = PENTATONIC_LADDER[index] ?? 523.25
          scheduleTone(ctx, out, 'sine', root, root, now, 0.24, 0.34, 0.004)
          scheduleTone(ctx, out, 'triangle', root * 2, root * 2, now, 0.18, 0.14, 0.003)

          if (streak >= 3) {
            const fifth = root * FIFTH_RATIO
            scheduleTone(ctx, out, 'sine', fifth, fifth, now + 0.04, 0.26, 0.28, 0.004)
            scheduleTone(ctx, out, 'triangle', fifth * 2, fifth * 2, now + 0.04, 0.19, 0.12, 0.003)
          }
          if (streak >= 5) {
            scheduleTone(ctx, out, 'sine', root * 2, root * 2, now + 0.075, 0.28, 0.22, 0.004)
            scheduleNoiseBurst(ctx, out, noise, 'bandpass', 1900, 1.2, now + 0.02, 0.13, 0.14)
          }
          if (streak >= 7) {
            const fifth = root * FIFTH_RATIO
            scheduleTone(ctx, out, 'triangle', fifth * 2, fifth * 2, now + 0.105, 0.3, 0.2, 0.004)
            scheduleNoiseBurst(ctx, out, noise, 'bandpass', 2400, 1.4, now + 0.04, 0.16, 0.18)
          }
        })
      },
      whoosh() {
        withOutput((ctx, out, _noise, now) => {
          const filter = ctx.createBiquadFilter()
          filter.type = 'lowpass'
          filter.frequency.setValueAtTime(900, now)
          filter.Q.value = 0.8
          filter.connect(out)
          scheduleTone(ctx, filter, 'triangle', 340, 275, now, 0.075, 0.24, 0.006)
          scheduleTone(ctx, filter, 'triangle', 275, 230, now + 0.055, 0.11, 0.2, 0.006)
        })
      },
      foul() {
        withOutput((ctx, out, _noise, now) => {
          const filter = ctx.createBiquadFilter()
          filter.type = 'lowpass'
          filter.frequency.setValueAtTime(540, now)
          filter.frequency.exponentialRampToValueAtTime(190, now + 0.24)
          filter.Q.value = 2.4
          filter.connect(out)
          scheduleTone(ctx, filter, 'sawtooth', 210, 115, now, 0.22, 0.24, 0.005)
          scheduleTone(ctx, filter, 'square', 148, 92, now + 0.04, 0.2, 0.14, 0.005)
        })
      },
      undo() {
        withOutput((ctx, out, _noise, now) => {
          const osc = ctx.createOscillator()
          const gain = ctx.createGain()
          osc.type = 'triangle'
          osc.frequency.setValueAtTime(320, now)
          osc.frequency.exponentialRampToValueAtTime(580, now + 0.08)
          gain.gain.setValueAtTime(0.0005, now)
          gain.gain.exponentialRampToValueAtTime(0.24, now + 0.068)
          gain.gain.linearRampToValueAtTime(0.0001, now + 0.085)
          osc.connect(gain)
          gain.connect(out)
          osc.start(now)
          osc.stop(now + 0.1)
        })
      },
      tick(second = 10) {
        withOutput((ctx, out, noise, now) => {
          let pitchMult = 1
          if (second <= 3 && second > 0) {
            const steps = 4 - Math.ceil(second)
            pitchMult = Math.pow(SEMITONE_RATIO, steps)
          }
          scheduleNoiseBurst(ctx, out, noise, 'highpass', 2400 * pitchMult, 2.0, now, 0.025, 0.22)
          scheduleTone(ctx, out, 'sine', 95 * pitchMult, 42 * pitchMult, now, 0.11, 0.34, 0.004)
        })
      },
      buzzer() {
        withOutput((ctx, out, _noise, now) => {
          const filter = ctx.createBiquadFilter()
          filter.type = 'lowpass'
          filter.frequency.setValueAtTime(650, now)
          filter.frequency.exponentialRampToValueAtTime(280, now + 0.58)
          filter.Q.value = 3.2

          const gain = ctx.createGain()
          gain.gain.setValueAtTime(0.0001, now)
          gain.gain.linearRampToValueAtTime(0.32, now + 0.015)
          gain.gain.setValueAtTime(0.28, now + 0.42)
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.58)

          const oscA = ctx.createOscillator()
          oscA.type = 'sawtooth'
          oscA.frequency.setValueAtTime(146.8, now)

          const oscB = ctx.createOscillator()
          oscB.type = 'sawtooth'
          oscB.frequency.setValueAtTime(149.2, now)

          oscA.connect(filter)
          oscB.connect(filter)
          filter.connect(gain)
          gain.connect(out)

          oscA.start(now)
          oscB.start(now)
          oscA.stop(now + 0.6)
          oscB.stop(now + 0.6)
        })
      },
      playSweepFanfare() {
        withOutput((ctx, out, _noise, now) => {
          const arp = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98]
          arp.forEach((freq, i) => {
            const start = now + i * 0.055
            scheduleTone(ctx, out, 'sine', freq, freq, start, 0.36, 0.24, 0.004)
            scheduleTone(ctx, out, 'triangle', freq * 2, freq * 2, start + 0.01, 0.24, 0.08, 0.003)
          })
        })
      },
      podiumStep(rank: 1 | 2 | 3 = 3) {
        withOutput((ctx, out, noise, now) => {
          scheduleTone(ctx, out, 'sine', 110, 65, now, 0.42, 0.42, 0.005)
          scheduleNoiseBurst(ctx, out, noise, 'lowpass', 320, 1.0, now, 0.14, 0.16)
          const triad =
            rank === 2
              ? [293.66, 369.99, 440.0]
              : rank === 1
                ? [329.63, 415.3, 493.88]
                : [261.63, 329.63, 392.0]
          triad.forEach((freq, idx) => {
            const t = now + 0.05 + idx * 0.07
            scheduleTone(ctx, out, 'triangle', freq, freq, t, 0.45, 0.22, 0.008)
            scheduleTone(ctx, out, 'sine', freq * 2, freq * 2, t, 0.35, 0.08, 0.008)
          })
        })
      },
      drumroll() {
        withOutput((ctx, out, noise, now) => {
          const totalDuration = 1.35
          let t = 0
          let step = 0
          while (t < totalDuration) {
            const progress = t / totalDuration
            const rate = 18 + (32 - 18) * progress
            const interval = 1 / rate
            const gain = 0.06 + 0.22 * progress * progress
            const filterFreq = 1200 + 900 * progress
            scheduleNoiseBurst(ctx, out, noise, 'bandpass', filterFreq, 1.6, now + t, 0.032, gain)
            if (step % 2 === 0) {
              scheduleTone(ctx, out, 'triangle', 165 + 40 * progress, 120, now + t, 0.025, gain * 0.26, 0.002)
            }
            t += interval
            step += 1
          }
        })
      },
      victoryFanfare() {
        withOutput((ctx, out, _noise, now) => {
          const padNotes = [261.63, 329.63, 392.0, 493.88, 587.33]
          padNotes.forEach((freq) => {
            scheduleTone(ctx, out, 'triangle', freq, freq, now, 1.55, 0.09, 0.04)
            scheduleTone(ctx, out, 'sine', freq, freq, now, 1.6, 0.07, 0.05)
          })
          const melody = [
            { freq: 523.25, t: 0.0, dur: 0.22 },
            { freq: 783.99, t: 0.14, dur: 0.22 },
            { freq: 880.0, t: 0.28, dur: 0.22 },
            { freq: 987.77, t: 0.42, dur: 0.22 },
            { freq: 1046.5, t: 0.56, dur: 0.95 },
          ]
          melody.forEach(({ freq, t, dur }) => {
            scheduleTone(ctx, out, 'sawtooth', freq, freq, now + t, dur, 0.08, 0.008)
            scheduleTone(ctx, out, 'triangle', freq, freq, now + t, dur, 0.18, 0.006)
            scheduleTone(ctx, out, 'sine', freq * 2, freq * 2, now + t, dur * 0.75, 0.07, 0.004)
          })
          const sparkles = [1567.98, 2093.0, 1975.53, 2349.32, 2637.02]
          sparkles.forEach((freq, i) => {
            const start = now + 0.56 + i * 0.085
            scheduleTone(ctx, out, 'sine', freq, freq, start, 0.45, 0.08, 0.003)
          })
        })
      },
      wheelTick() {
        withOutput((ctx, out, noise, now) => {
          scheduleTone(ctx, out, 'triangle', 1100, 620, now, 0.022, 0.22, 0.001)
          scheduleNoiseBurst(ctx, out, noise, 'highpass', 2800, 2.2, now, 0.014, 0.1)
        })
      },
      hotPotatoBell() {
        withOutput((ctx, out, noise, now) => {
          const notes = [1046.5, 1318.51, 1567.98]
          notes.forEach((freq, idx) => {
            const t = now + idx * 0.035
            scheduleTone(ctx, out, 'sine', freq, freq, t, 0.42, 0.24, 0.002)
            scheduleTone(ctx, out, 'triangle', freq * 2, freq * 2, t, 0.25, 0.09, 0.002)
          })
          scheduleNoiseBurst(ctx, out, noise, 'bandpass', 4200, 2.0, now, 0.22, 0.16)
        })
      },
      unwrapSparkle() {
        withOutput((ctx, out, noise, now) => {
          scheduleNoiseBurst(ctx, out, noise, 'bandpass', 2100, 1.1, now, 0.12, 0.2)
          const arp = [659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0]
          arp.forEach((freq, i) => {
            const t = now + 0.03 + i * 0.048
            scheduleTone(ctx, out, 'sine', freq, freq, t, 0.34, 0.2, 0.003)
            scheduleTone(ctx, out, 'triangle', freq * 1.5, freq * 1.5, t + 0.01, 0.18, 0.07, 0.003)
          })
        })
      },
      swapWhoosh() {
        withOutput((ctx, out, noise, now) => {
          scheduleNoiseBurst(ctx, out, noise, 'bandpass', 1100, 1.5, now, 0.14, 0.18)
          scheduleTone(ctx, out, 'triangle', 280, 620, now, 0.11, 0.22, 0.005)
          scheduleTone(ctx, out, 'triangle', 640, 320, now + 0.09, 0.12, 0.2, 0.005)
        })
      },
      betOffer() {
        withOutput((ctx, out, _noise, now) => {
          scheduleTone(ctx, out, 'triangle', 146.83, 146.83, now, 0.48, 0.2, 0.03)
          scheduleTone(ctx, out, 'sine', 220.0, 220.0, now + 0.04, 0.44, 0.18, 0.03)
          scheduleTone(ctx, out, 'triangle', 880.0, 880.0, now + 0.16, 0.36, 0.24, 0.004)
          scheduleTone(ctx, out, 'sine', 1318.51, 1318.51, now + 0.2, 0.28, 0.12, 0.004)
        })
      },
      betAccept() {
        withOutput((ctx, out, noise, now) => {
          scheduleTone(ctx, out, 'sine', 120, 52, now, 0.18, 0.4, 0.003)
          scheduleNoiseBurst(ctx, out, noise, 'bandpass', 1600, 1.4, now, 0.12, 0.2)
          scheduleTone(ctx, out, 'triangle', 392.0, 392.0, now + 0.03, 0.2, 0.24, 0.004)
          scheduleTone(ctx, out, 'triangle', 587.33, 587.33, now + 0.1, 0.24, 0.26, 0.004)
          scheduleTone(ctx, out, 'sine', 783.99, 783.99, now + 0.17, 0.34, 0.26, 0.004)
        })
      },
      betGoalHit() {
        withOutput((ctx, out, _noise, now) => {
          const arp = [1046.5, 1318.51, 1567.98, 2093.0]
          arp.forEach((freq, i) => {
            const t = now + i * 0.048
            scheduleTone(ctx, out, 'sine', freq, freq, t, 0.32, 0.22, 0.003)
            scheduleTone(ctx, out, 'triangle', freq * 0.5, freq * 0.5, t, 0.22, 0.08, 0.003)
          })
        })
      },
      betWinFanfare() {
        withOutput((ctx, out, _noise, now) => {
          const pad = [261.63, 329.63, 392.0, 523.25]
          pad.forEach((freq) => {
            scheduleTone(ctx, out, 'triangle', freq, freq, now, 0.95, 0.1, 0.02)
          })
          const arp = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0]
          arp.forEach((freq, i) => {
            const t = now + i * 0.055
            scheduleTone(ctx, out, 'sine', freq, freq, t, 0.38, 0.22, 0.003)
            scheduleTone(ctx, out, 'triangle', freq * 2, freq * 2, t + 0.01, 0.24, 0.07, 0.003)
          })
        })
      },
      betLoseSting() {
        withOutput((ctx, out, _noise, now) => {
          const filter = ctx.createBiquadFilter()
          filter.type = 'lowpass'
          filter.frequency.setValueAtTime(760, now)
          filter.Q.value = 1.4
          filter.connect(out)
          scheduleTone(ctx, filter, 'triangle', 311.13, 305.0, now, 0.2, 0.26, 0.006)
          scheduleTone(ctx, filter, 'triangle', 261.63, 256.0, now + 0.16, 0.22, 0.26, 0.006)
          scheduleTone(ctx, filter, 'triangle', 220.0, 198.0, now + 0.34, 0.42, 0.28, 0.008)
        })
      },
    }),
    [unlock, withOutput],
  )
}
