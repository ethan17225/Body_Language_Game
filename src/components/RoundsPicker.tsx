import { Minus, Plus, Zap } from 'lucide-react'
import { MAX_ROUNDS, MIN_ROUNDS, ROUND_PRESETS } from '../lib/allInBet.ts'

export function RoundsPicker({
  value,
  onChange,
}: {
  value: number
  onChange: (rounds: number) => void
}) {
  return (
    <div className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="font-display text-2xl font-extrabold">Rounds</h2>
          <span className="rounded-full border border-amber/45 bg-amber/15 px-2.5 py-0.5 text-[11px] font-extrabold tracking-wider text-amber uppercase">
            Estimate
          </span>
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-bold text-coral-light">
          <Zap aria-hidden size={13} strokeWidth={2.75} className="fill-coral-light/30" />
          All in or Die on final round
        </span>
      </div>
      <p className="mt-1 text-sm text-cream/70">
        Every team gets the comeback bet on the last round. You can keep playing after.
      </p>

      <div className="mt-3 grid grid-cols-4 gap-2">
        {ROUND_PRESETS.map((preset) => {
          const on = value === preset
          return (
            <button
              key={preset}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(preset)}
              className={`tactile-btn tactile-btn-sm min-h-12 rounded-2xl border-[2.5px] font-display text-lg font-extrabold tabular-nums ${
                on
                  ? 'border-ink bg-cream text-ink [--btn-shadow:var(--ink-shadow)]'
                  : 'border-frost/30 bg-ink-surface/75 text-cream [--btn-shadow:var(--ink-shadow)]'
              }`}
            >
              {preset}
            </button>
          )
        })}
      </div>

      <div className="mt-2.5 flex min-h-13 items-center gap-2 rounded-2xl border-[2.5px] border-ink bg-cream px-2 text-ink shadow-[0_4px_0_var(--ink-shadow)]">
        <button
          type="button"
          aria-label="Decrease rounds"
          disabled={value <= MIN_ROUNDS}
          onClick={() => onChange(Math.max(MIN_ROUNDS, value - 1))}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border-2 border-ink bg-cream-deck text-ink"
        >
          <Minus aria-hidden size={18} strokeWidth={3} />
        </button>
        <input
          aria-label="Estimated number of rounds"
          type="number"
          inputMode="numeric"
          min={MIN_ROUNDS}
          max={MAX_ROUNDS}
          value={value}
          onChange={(event) => {
            const rounds = Number(event.target.value)
            if (!Number.isInteger(rounds)) return
            onChange(rounds)
          }}
          className="min-h-11 w-full bg-transparent text-center font-display text-2xl font-extrabold outline-none tabular-nums"
        />
        <span className="shrink-0 text-xs font-bold text-ink/65 uppercase">
          {value === 1 ? 'round' : 'rounds'}
        </span>
        <button
          type="button"
          aria-label="Increase rounds"
          disabled={value >= MAX_ROUNDS}
          onClick={() => onChange(Math.min(MAX_ROUNDS, value + 1))}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border-2 border-ink bg-cream-deck text-ink"
        >
          <Plus aria-hidden size={18} strokeWidth={3} />
        </button>
      </div>
    </div>
  )
}
