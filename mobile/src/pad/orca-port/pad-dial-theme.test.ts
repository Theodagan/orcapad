import { describe, expect, it } from 'vitest'
import type { DialColorRole } from '../../../modules/pocketdeck-pad/dial-theme'
import { paletteForScheme } from '../../theme/mobile-theme'
import { dialTheme } from './pad-dial-theme'

type Rgb = readonly [number, number, number]

function over(color: string, ground: Rgb): Rgb {
  const [alpha, ...channels] = [1, 3, 5, 7].map((at) =>
    Number.parseInt(color.slice(at, at + 2), 16)
  )
  const mix = (channel: number, under: number) => under + (channel - under) * (alpha! / 255)
  return [mix(channels[0]!, ground[0]), mix(channels[1]!, ground[1]), mix(channels[2]!, ground[2])]
}

function luminance(color: Rgb): number {
  const [r, g, b] = color.map((channel) => {
    const c = channel / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

function contrast(a: Rgb, b: Rgb): number {
  const [dim, bright] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (bright! + 0.05) / (dim! + 0.05)
}

/** Ink, then the surfaces under it from the nearest down. */
type Pair = [DialColorRole, ...DialColorRole[]]

const TEXT: Pair[] = [
  ['hubInk', 'hub'],
  ['slotInk', 'slot'],
  ['selectedInk', 'selected'],
  ['decisionSelectedInk', 'decisionSelected'],
  ['badgeInk', 'badge'],
  ['title', 'card'],
  ['crumbs', 'card'],
  ['lead', 'inset'],
  ['toneBusy', 'inset'],
  ['toneAttention', 'inset'],
  ['toneError', 'inset'],
  ['toneOk', 'inset'],
  ['detail', 'inset'],
  ['empty', 'inset'],
  ['keyInk', 'key'],
  ['decisionBannerInk', 'decisionBanner', 'card'],
  ['bannerTitle', 'decisionBanner', 'card'],
  ['bannerNote', 'decisionBanner', 'card'],
  ['dangerBannerInk', 'dangerBanner', 'card'],
  ['bannerTitle', 'dangerBanner', 'card'],
  ['bannerNote', 'dangerBanner', 'card'],
  ['tuiBannerInk', 'tuiBanner', 'card'],
  ['bannerTitle', 'tuiBanner', 'card'],
  ['bannerNote', 'tuiBanner', 'card'],
  ['pillInk', 'pill'],
  ['pillNextInk', 'pill'],
  ['pillDetail', 'pill'],
  ['ringTitle', 'veilFar']
]

const MARKS: Pair[] = [
  ['slotGlyph', 'slot'],
  ['icon', 'inset'],
  ['brandInk', 'inset'],
  ['keyYes', 'key'],
  ['keyNo', 'key'],
  ['selected', 'band'],
  ['selected', 'pill'],
  ['decisionSelected', 'band'],
  ['pointer', 'veilNear'],
  ['decisionPointer', 'veilSummoned'],
  ['tuiPointer', 'veilSummoned'],
  ['decisionEdge', 'band'],
  ['decisionEdge', 'card'],
  ['dangerPointer', 'veilSummoned'],
  ['dangerEdge', 'band'],
  ['dangerEdge', 'card'],
  ['tuiEdge', 'band'],
  ['tuiEdge', 'card']
]

describe.each(['dark', 'light'] as const)('wheel theme, %s', (scheme) => {
  const palette = paletteForScheme(scheme)
  const { colors } = dialTheme(palette, scheme)
  // A veil lets through what is behind it: the app's page or its terminal.
  const behind = [palette.bgBase, palette.terminalBg].map((hex) =>
    over(`#ff${hex.slice(1)}`, [0, 0, 0])
  )

  it.each([
    ['text', 4.5, TEXT],
    ['marks', 3, MARKS]
  ] as const)('keeps %s readable at %s:1', (_, minimum, pairs) => {
    const failures = pairs.flatMap(([ink, ...surfaces]) =>
      behind.flatMap((app) => {
        const ground = surfaces.reduceRight((under, role) => over(colors[role], under), app)
        const ratio = contrast(over(colors[ink], ground), ground)
        return ratio >= minimum ? [] : [`${ink} on ${surfaces.join(' on ')}: ${ratio.toFixed(2)}`]
      })
    )
    expect(failures).toEqual([])
  })
})
