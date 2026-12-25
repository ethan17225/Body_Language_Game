export interface TeamAvatarPreset {
  id: string
  label: string
  emoji: string
}

export const TEAM_AVATAR_PRESETS: readonly TeamAvatarPreset[] = [
  { id: 'fox', label: 'Fox', emoji: '🦊' },
  { id: 'dragon', label: 'Dragon', emoji: '🐉' },
  { id: 'rocket', label: 'Rocket', emoji: '🚀' },
  { id: 'crown', label: 'Crown', emoji: '👑' },
  { id: 'bolt', label: 'Bolt', emoji: '⚡' },
  { id: 'octopus', label: 'Octopus', emoji: '🐙' },
  { id: 'unicorn', label: 'Unicorn', emoji: '🦄' },
  { id: 'alien', label: 'Alien', emoji: '👾' },
  { id: 'robot', label: 'Robot', emoji: '🤖' },
  { id: 'tiger', label: 'Tiger', emoji: '🐯' },
  { id: 'frog', label: 'Frog', emoji: '🐸' },
  { id: 'shark', label: 'Shark', emoji: '🦈' },
  { id: 'taco', label: 'Taco', emoji: '🌮' },
  { id: 'ghost', label: 'Ghost', emoji: '👻' },
  { id: 'dino', label: 'Dino', emoji: '🦖' },
  { id: 'star', label: 'Star', emoji: '🌟' },
]

const PRESET_MAP = new Map<string, TeamAvatarPreset>(
  TEAM_AVATAR_PRESETS.map((preset) => [preset.id, preset]),
)

const PRESET_PREFIX = 'preset:'
const MAX_HTTPS_URL_LEN = 2048
const MAX_DATA_URL_LEN = 60_000
const SAFE_RASTER_DATA_URL_RE = /^data:image\/(?:webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/

export function makePresetAvatar(id: string): string {
  return `${PRESET_PREFIX}${id}`
}

export function getPresetAvatar(avatar: string | undefined): TeamAvatarPreset | null {
  if (!avatar || !avatar.startsWith(PRESET_PREFIX)) return null
  const id = avatar.slice(PRESET_PREFIX.length)
  return PRESET_MAP.get(id) ?? null
}

export function isImageAvatarUrl(avatar: string | undefined): boolean {
  if (!avatar) return false
  if (avatar.startsWith('https://')) {
    if (avatar.length > MAX_HTTPS_URL_LEN) return false
    try {
      return new URL(avatar).protocol === 'https:'
    } catch {
      return false
    }
  }
  return avatar.length <= MAX_DATA_URL_LEN && SAFE_RASTER_DATA_URL_RE.test(avatar)
}

export function normalizeTeamAvatar(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (trimmed.length === 0) return undefined

  if (trimmed.startsWith(PRESET_PREFIX)) {
    const id = trimmed.slice(PRESET_PREFIX.length)
    return PRESET_MAP.has(id) ? `${PRESET_PREFIX}${id}` : undefined
  }

  if (trimmed.startsWith('https://')) {
    if (trimmed.length > MAX_HTTPS_URL_LEN) return undefined
    try {
      const parsed = new URL(trimmed)
      return parsed.protocol === 'https:' ? trimmed : undefined
    } catch {
      return undefined
    }
  }

  if (trimmed.length <= MAX_DATA_URL_LEN && SAFE_RASTER_DATA_URL_RE.test(trimmed)) {
    return trimmed
  }

  return undefined
}
