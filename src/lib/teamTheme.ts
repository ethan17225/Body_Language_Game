export const DEFAULT_TEAM_COLORS = ['#FF5E5B', '#00A8E8', '#FFBE0B', '#00C49A'] as const

export interface TeamColorPreset {
  hex: string
  name: string
}

export const TEAM_COLOR_PRESETS: readonly TeamColorPreset[] = [
  { hex: '#FF5E5B', name: 'Coral' },
  { hex: '#00A8E8', name: 'Sky' },
  { hex: '#FFBE0B', name: 'Marigold' },
  { hex: '#00C49A', name: 'Mint' },
  { hex: '#FF7A00', name: 'Tangerine' },
  { hex: '#F72585', name: 'Hot Pink' },
  { hex: '#A855F7', name: 'Violet' },
  { hex: '#6366F1', name: 'Indigo' },
  { hex: '#84CC16', name: 'Lime' },
  { hex: '#14B8A6', name: 'Teal' },
  { hex: '#EC4899', name: 'Berry' },
  { hex: '#38BDF8', name: 'Ice Blue' },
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

const INK_HEX = '#14141F'
const CREAM_HEX = '#FFFBF5'
const INK_LUM = relativeLuminance(INK_HEX)
const CREAM_LUM = relativeLuminance(CREAM_HEX)

export function getContrastTextColor(hex: string): '#14141F' | '#FFFBF5' {
  const normalized = normalizeHexColor(hex)
  if (!normalized) return INK_HEX
  const lum = relativeLuminance(normalized)
  return contrastRatio(lum, CREAM_LUM) > contrastRatio(lum, INK_LUM) ? CREAM_HEX : INK_HEX
}

export function getContrastTone(hex: string): 'ink' | 'cream' {
  return getContrastTextColor(hex) === CREAM_HEX ? 'cream' : 'ink'
}
