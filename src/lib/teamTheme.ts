export const THEME_INK = '#142938' as const
export const THEME_CREAM = '#F8F5EC' as const

export const DEFAULT_TEAM_COLORS = ['#D43F3A', '#4696A9', '#F5BD4B', '#3E8F5B'] as const

export interface TeamColorPreset {
  hex: string
  name: string
}

export const TEAM_COLOR_PRESETS: readonly TeamColorPreset[] = [
  { hex: '#D43F3A', name: 'Crimson' },
  { hex: '#4696A9', name: 'Glacier' },
  { hex: '#F5BD4B', name: 'Honey Gold' },
  { hex: '#3E8F5B', name: 'Pine' },
  { hex: '#D06735', name: 'Gingerbread' },
  { hex: '#8BC0D0', name: 'Frost' },
  { hex: '#C83E6B', name: 'Holly Berry' },
  { hex: '#6D5BD0', name: 'Winter Plum' },
  { hex: '#2A8C82', name: 'Spruce' },
  { hex: '#E88D2A', name: 'Hearth' },
  { hex: '#B63530', name: 'Ribbon Red' },
  { hex: '#F8DC9E', name: 'Starlight' },
]

const HEX_3_RE = /^#([0-9a-fA-F]{3})$/
const HEX_6_RE = /^#([0-9a-fA-F]{6})$/

export function normalizeHexColor(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  const match3 = HEX_3_RE.exec(trimmed)
  if (match3?.[1]) {
    const [r, g, b] = match3[1]
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase()
  }
  const match6 = HEX_6_RE.exec(trimmed)
  if (match6?.[1]) {
    return `#${match6[1]}`.toUpperCase()
  }
  return null
}

function srgbToLinear(channel: number): number {
  const c = channel / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function relativeLuminance(hex: string): number {
  const r = Number.parseInt(hex.slice(1, 3), 16)
  const g = Number.parseInt(hex.slice(3, 5), 16)
  const b = Number.parseInt(hex.slice(5, 7), 16)
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b)
}

function contrastRatio(lumA: number, lumB: number): number {
  const lighter = Math.max(lumA, lumB)
  const darker = Math.min(lumA, lumB)
  return (lighter + 0.05) / (darker + 0.05)
}

const INK_HEX = THEME_INK
const CREAM_HEX = THEME_CREAM
const INK_LUM = relativeLuminance(INK_HEX)
const CREAM_LUM = relativeLuminance(CREAM_HEX)

export function getContrastTextColor(hex: string): typeof THEME_INK | typeof THEME_CREAM {
  const normalized = normalizeHexColor(hex)
  if (!normalized) return INK_HEX
  const lum = relativeLuminance(normalized)
  return contrastRatio(lum, CREAM_LUM) > contrastRatio(lum, INK_LUM) ? CREAM_HEX : INK_HEX
}

export function getContrastTone(hex: string): 'ink' | 'cream' {
  return getContrastTextColor(hex) === CREAM_HEX ? 'cream' : 'ink'
}
