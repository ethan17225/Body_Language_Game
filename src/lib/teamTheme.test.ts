import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  getPresetAvatar,
  isImageAvatarUrl,
  makePresetAvatar,
  normalizeTeamAvatar,
} from './teamAvatars.ts'
import {
  getContrastTextColor,
  getContrastTone,
  normalizeHexColor,
} from './teamTheme.ts'

describe('teamTheme', () => {
  it('normalizes 3-digit and 6-digit hex colors and rejects invalid values', () => {
    assert.equal(normalizeHexColor('#ff5e5b'), '#FF5E5B')
    assert.equal(normalizeHexColor(' #0af '), '#00AAFF')
    assert.equal(normalizeHexColor('#ABC'), '#AABBCC')
    assert.equal(normalizeHexColor('red'), null)
    assert.equal(normalizeHexColor('#12345'), null)
    assert.equal(normalizeHexColor('#GGGGGG'), null)
    assert.equal(normalizeHexColor(null), null)
    assert.equal(normalizeHexColor(undefined), null)
  })

  it('picks high-contrast text color and tone for light and dark swatches', () => {
    assert.equal(getContrastTextColor('#FFBE0B'), '#14141F')
    assert.equal(getContrastTone('#FFBE0B'), 'ink')
    assert.equal(getContrastTextColor('#FFFBF5'), '#14141F')
    assert.equal(getContrastTone('#FFFBF5'), 'ink')
    assert.equal(getContrastTextColor('#1E293B'), '#FFFBF5')
    assert.equal(getContrastTone('#1E293B'), 'cream')
    assert.equal(getContrastTextColor('#4C1D95'), '#FFFBF5')
    assert.equal(getContrastTone('#4C1D95'), 'cream')
    assert.equal(getContrastTextColor('not-a-color'), '#14141F')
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
