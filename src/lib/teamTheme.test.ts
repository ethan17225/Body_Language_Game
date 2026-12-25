import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  getPresetAvatar,
  isImageAvatarUrl,
  makePresetAvatar,
  normalizeTeamAvatar,
} from './teamAvatars.ts'
import {
  DEFAULT_TEAM_COLORS,
  THEME_CREAM,
  THEME_INK,
  getContrastTextColor,
  getContrastTone,
  normalizeHexColor,
} from './teamTheme.ts'

describe('teamTheme', () => {
  it('normalizes 3-digit and 6-digit hex colors and rejects invalid values', () => {
    assert.equal(normalizeHexColor('#d43f3a'), '#D43F3A')
    assert.equal(normalizeHexColor(' #0af '), '#00AAFF')
    assert.equal(normalizeHexColor('#ABC'), '#AABBCC')
    assert.equal(normalizeHexColor('red'), null)
    assert.equal(normalizeHexColor('#12345'), null)
    assert.equal(normalizeHexColor('#GGGGGG'), null)
    assert.equal(normalizeHexColor(null), null)
    assert.equal(normalizeHexColor(undefined), null)
  })

  it('picks high-contrast text color and tone for light, dark, and default logo swatches', () => {
    assert.equal(getContrastTextColor('#F5BD4B'), THEME_INK)
    assert.equal(getContrastTone('#F5BD4B'), 'ink')
    assert.equal(getContrastTextColor('#F8F5EC'), THEME_INK)
    assert.equal(getContrastTone('#F8F5EC'), 'ink')
    assert.equal(getContrastTextColor('#1E3A4E'), THEME_CREAM)
    assert.equal(getContrastTone('#1E3A4E'), 'cream')
    assert.equal(getContrastTextColor('#4C1D95'), THEME_CREAM)
    assert.equal(getContrastTone('#4C1D95'), 'cream')
    assert.equal(getContrastTextColor('not-a-color'), THEME_INK)
    for (const color of DEFAULT_TEAM_COLORS) {
      const picked = getContrastTextColor(color)
      assert.ok(picked === THEME_INK || picked === THEME_CREAM)
    }
  })
})

describe('teamAvatars', () => {
  it('accepts valid presets, https URLs, and safe raster data URLs', () => {
    const dragon = makePresetAvatar('dragon')
    assert.equal(normalizeTeamAvatar(dragon), 'preset:dragon')
    assert.equal(getPresetAvatar(dragon)?.emoji, '🐉')
    assert.equal(isImageAvatarUrl(dragon), false)

    const r2Url = 'https://blg-team-avatars.thehai-nguyen-dev.workers.dev/avatars/abc-123.webp'
    assert.equal(normalizeTeamAvatar(r2Url), r2Url)
    assert.equal(isImageAvatarUrl(r2Url), true)

    const pngDataUrl =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
    assert.equal(normalizeTeamAvatar(pngDataUrl), pngDataUrl)
    assert.equal(isImageAvatarUrl(pngDataUrl), true)
  })

  it('rejects unknown presets, unsafe schemes, SVG data URLs, and oversized values', () => {
    assert.equal(normalizeTeamAvatar('preset:does-not-exist'), undefined)
    assert.equal(normalizeTeamAvatar('http://example.com/a.png'), undefined)
    assert.equal(normalizeTeamAvatar('javascript:alert(1)'), undefined)
    assert.equal(normalizeTeamAvatar('data:image/svg+xml;base64,PHN2Zz4='), undefined)
    assert.equal(normalizeTeamAvatar(`https://example.com/${'a'.repeat(2050)}.png`), undefined)
    assert.equal(normalizeTeamAvatar(`data:image/webp;base64,${'A'.repeat(60_005)}`), undefined)
    assert.equal(normalizeTeamAvatar('   '), undefined)
    assert.equal(normalizeTeamAvatar(123), undefined)
  })
})
