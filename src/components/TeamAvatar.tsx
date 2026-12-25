import { useEffect, useState } from 'react'
import { getPresetAvatar, isImageAvatarUrl } from '../lib/teamAvatars.ts'
import { getContrastTextColor } from '../lib/teamTheme.ts'

export type TeamAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl'

const SIZE_CLASSES: Record<
  TeamAvatarSize,
  { box: string; text: string; emoji: string; border: string; radius: string }
> = {
  xs: {
    box: 'h-6 w-6',
    text: 'text-xs',
    emoji: 'text-sm leading-none',
    border: 'border-[1.5px]',
    radius: 'rounded-lg',
  },
  sm: {
    box: 'h-8 w-8',
    text: 'text-sm',
    emoji: 'text-lg leading-none',
    border: 'border-2',
    radius: 'rounded-lg',
  },
  md: {
    box: 'h-11 w-11',
    text: 'text-lg',
    emoji: 'text-2xl leading-none',
    border: 'border-2',
    radius: 'rounded-xl',
  },
  lg: {
    box: 'h-16 w-16 sm:h-18 sm:w-18',
    text: 'text-3xl',
    emoji: 'text-4xl leading-none',
    border: 'border-[3px]',
    radius: 'rounded-2xl',
  },
  xl: {
    box: 'h-24 w-24 sm:h-28 sm:w-28',
    text: 'text-5xl sm:text-6xl',
    emoji: 'text-5xl sm:text-6xl leading-none',
    border: 'border-[3.5px]',
    radius: 'rounded-[28px]',
  },
}

export function TeamAvatar({
  team,
  size = 'md',
  fallbackLabel = 'T',
  className = '',
}: {
  team: { name: string; color: string; avatar?: string }
  size?: TeamAvatarSize
  fallbackLabel?: string
  className?: string
}) {
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null)
  const avatar = team.avatar

  useEffect(() => {
    setBrokenUrl(null)
  }, [avatar])

  const preset = getPresetAvatar(avatar)
  const showImage = Boolean(avatar && isImageAvatarUrl(avatar) && brokenUrl !== avatar)
  const styles = SIZE_CLASSES[size]
  const textColor = getContrastTextColor(team.color)
  const initial = (team.name.trim()[0] ?? fallbackLabel).toUpperCase()

  return (
    <span
      aria-hidden="true"
      className={`relative grid shrink-0 place-items-center overflow-hidden border-ink font-display font-extrabold select-none ${styles.box} ${styles.border} ${styles.radius} ${className}`}
      style={{
        backgroundColor: team.color,
        color: textColor,
      }}
    >
      {showImage ? (
        <img
          src={avatar}
          alt=""
          decoding="async"
          draggable={false}
          className="h-full w-full object-cover"
          onError={() => {
            if (avatar) setBrokenUrl(avatar)
          }}
        />
      ) : preset ? (
        <span className={styles.emoji}>{preset.emoji}</span>
      ) : (
        <span className={styles.text}>{initial}</span>
      )}
    </span>
  )
}
