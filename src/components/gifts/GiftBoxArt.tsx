import { useEffect, useState } from 'react'
import { Shield } from 'lucide-react'
import { GIFT_WRAP_STYLES } from '../../data/giftPrompts.ts'
import { isImageAvatarUrl } from '../../lib/teamAvatars.ts'
import type { GiftBox, GiftWrapStyle } from '../../types/gifts.ts'

export function GiftBoxIllustration({
  wrapStyle,
  className = '',
}: {
  wrapStyle: GiftWrapStyle
  className?: string
}) {
  const palette = GIFT_WRAP_STYLES[wrapStyle]
  return (
    <svg
      viewBox="0 0 120 120"
      aria-hidden="true"
      className={className}
      fill="none"
    >
      {/* Box body */}
      <rect
        x="20"
        y="46"
        width="80"
        height="60"
        rx="10"
        fill={palette.bg}
        stroke="#142938"
        strokeWidth="5"
      />
      {/* Shadow edge */}
      <rect x="23" y="88" width="74" height="15" rx="6" fill={palette.shadow} fillOpacity="0.35" />
      {/* Vertical ribbon */}
      <rect x="51" y="46" width="18" height="60" fill={palette.ribbon} stroke="#142938" strokeWidth="4" />
      {/* Lid */}
      <rect
        x="14"
        y="30"
        width="92"
        height="22"
        rx="8"
        fill={palette.bg}
        stroke="#142938"
        strokeWidth="5"
      />
      {/* Lid ribbon */}
      <rect x="51" y="30" width="18" height="22" fill={palette.ribbon} stroke="#142938" strokeWidth="4" />
      {/* Bow left */}
      <path
        d="M58 30C44 10 24 14 34 28C39 34 52 32 58 30Z"
        fill={palette.bow}
        stroke="#142938"
        strokeWidth="4.5"
        strokeLinejoin="round"
      />
      {/* Bow right */}
      <path
        d="M62 30C76 10 96 14 86 28C81 34 68 32 62 30Z"
        fill={palette.bow}
        stroke="#142938"
        strokeWidth="4.5"
        strokeLinejoin="round"
      />
      {/* Center knot */}
      <circle cx="60" cy="30" r="8" fill={palette.ribbon} stroke="#142938" strokeWidth="4" />
      {/* Highlight */}
      <rect x="28" y="56" width="10" height="22" rx="5" fill="#F8F5EC" fillOpacity="0.28" />
    </svg>
  )
}

export function GiftVisual({
  gift,
  size = 'md',
  showShield = true,
  className = '',
}: {
  gift: Pick<GiftBox, 'number' | 'photoUrl' | 'wrapStyle' | 'shielded' | 'label'>
  size?: 'sm' | 'md' | 'lg'
  showShield?: boolean
  className?: string
}) {
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null)
  const palette = GIFT_WRAP_STYLES[gift.wrapStyle]

  useEffect(() => {
    setBrokenUrl(null)
  }, [gift.photoUrl])

  const showPhoto = Boolean(
    gift.photoUrl && isImageAvatarUrl(gift.photoUrl) && brokenUrl !== gift.photoUrl,
  )

  const sizeClass =
    size === 'sm'
      ? 'h-14 w-14 rounded-xl border-2'
      : size === 'lg'
        ? 'h-48 w-48 rounded-[26px] border-[3.5px]'
        : 'aspect-square w-full rounded-2xl border-[2.5px]'

  return (
    <div
      className={`relative overflow-hidden border-ink shadow-[0_4px_0_var(--ink-shadow)] ${sizeClass} ${className}`}
      style={{
        background: `linear-gradient(155deg, ${palette.bg} 0%, ${palette.shadow} 100%)`,
      }}
    >
      {showPhoto ? (
        <img
          src={gift.photoUrl}
          alt={gift.label || `Wrapped gift #${gift.number}`}
          className="h-full w-full object-cover"
          decoding="async"
          draggable={false}
          onError={() => {
            if (gift.photoUrl) setBrokenUrl(gift.photoUrl)
          }}
        />
      ) : (
        <div className="grid h-full w-full place-items-center bg-cream/12 p-2">
          <GiftBoxIllustration wrapStyle={gift.wrapStyle} className="h-full w-full" />
        </div>
      )}

      {/* Subtle ribbon corner accent */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit]"
        style={{
          boxShadow: `inset 0 0 0 3px ${palette.ribbon}55`,
        }}
      />

      {/* Brass #N tag */}
      <span className="absolute top-1.5 left-1.5 inline-flex items-center rounded-full border-2 border-ink bg-amber px-2 py-0.5 font-display text-xs leading-none font-extrabold text-ink shadow-[0_2px_0_var(--ink-shadow)] tabular-nums">
        #{gift.number}
      </span>

      {/* Frost shield badge */}
      {showShield && gift.shielded ? (
        <span
          aria-label="Protected by Frost Shield"
          className="absolute top-1.5 right-1.5 grid h-6 w-6 place-items-center rounded-full border-2 border-ink bg-teal-bright text-ink shadow-[0_2px_0_var(--ink-shadow)]"
        >
          <Shield size={12} strokeWidth={3} />
        </span>
      ) : null}
    </div>
  )
}
