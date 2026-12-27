import type { DialTheme } from '../../../modules/pocketdeck-pad/dial-theme'
import { codeFontFamily } from '../../theme/mobile-code-font'
import {
  concentricRadius,
  radii,
  spacing,
  type,
  type MobileColorScheme,
  type MobilePalette
} from '../../theme/mobile-theme'

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i
const RGBA = /^rgba\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*([\d.]+)\s*\)$/i

/** A token as `#AARRGGBB`, its own alpha scaled by `opacity`; throws on a format it cannot read. */
function argb(token: string, opacity = 1): string {
  let channels: number[]
  let alpha = 1
  if (HEX.test(token)) {
    const digits = token.length === 4 ? token.slice(1).replace(/./g, '$&$&') : token.slice(1)
    channels = [0, 2, 4].map((at) => Number.parseInt(digits.slice(at, at + 2), 16))
  } else {
    const match = RGBA.exec(token)
    if (!match) {
      throw new Error(`unreadable colour token: ${token}`)
    }
    channels = [Number(match[1]), Number(match[2]), Number(match[3])]
    alpha = Number(match[4])
  }
  const bytes = [Math.round(alpha * opacity * 255), ...channels]
  return `#${bytes.map((byte) => byte.toString(16).padStart(2, '0')).join('')}`
}

/** The one place Orca's tokens become wheel roles (ARCHITECTURE.md, "Wheel look"). */
export function dialTheme(palette: MobilePalette, scheme: MobileColorScheme): DialTheme {
  // White on dark's accentBlue is 4.2:1, under the 4.5:1 a label needs.
  const onSelected = scheme === 'dark' ? palette.bgBase : palette.onAccent
  return {
    colors: {
      veilNear: argb(palette.bgBase, 0.94),
      veilFar: argb(palette.bgBase, 0.45),
      veilSummoned: argb(palette.bgBase, 0.92),
      band: argb(palette.bgPanel),
      bandEdge: argb(palette.floatingCardBorder),
      tick: argb(palette.textMuted, 0.4),
      hub: argb(palette.bgRaised),
      hubEdge: argb(palette.borderSubtle),
      hubInk: argb(palette.textMuted),
      slot: argb(palette.sheetGroup),
      slotEdge: argb(palette.borderSubtle),
      slotInk: argb(palette.textPrimary),
      slotGlyph: argb(palette.textSecondary),
      selected: argb(palette.accentBlue),
      selectedInk: argb(onSelected),
      pointer: argb(palette.accentBlue),
      badge: argb(palette.countBadge),
      badgeInk: argb(palette.onCountBadge),
      card: argb(palette.bgPanel),
      cardEdge: argb(palette.floatingCardBorder),
      title: argb(palette.textPrimary),
      inset: argb(palette.bgRaised),
      insetEdge: argb(palette.borderSubtle),
      lead: argb(palette.textPrimary),
      toneBusy: argb(palette.agentWorking),
      toneAttention: argb(palette.agentQuestionText),
      // statusRed is 4.47:1 on light's bgRaised.
      toneError: argb(palette.answerCardDestructiveText),
      toneOk: argb(palette.agentDone),
      detail: argb(palette.textSecondary),
      empty: argb(palette.textMuted),
      icon: argb(palette.textSecondary),
      brandInk: argb(palette.textPrimary),
      key: argb(palette.sheetGroup),
      keyEdge: argb(palette.floatingCardBorder),
      keyInk: argb(palette.textSecondary),
      keyYes: argb(palette.statusGreen),
      keyNo: argb(palette.statusRed),
      bannerTitle: argb(palette.textPrimary),
      bannerNote: argb(palette.textSecondary),
      decisionEdge: argb(palette.agentQuestion),
      decisionBanner: argb(palette.agentQuestionTint),
      // Light's agentQuestionText is 4.3:1 on its own tint.
      decisionBannerInk: argb(scheme === 'dark' ? palette.agentQuestionText : palette.textPrimary),
      decisionSelected: argb(palette.surfaceBright),
      decisionSelectedInk: argb(palette.bgBase),
      decisionPointer: argb(palette.agentQuestion),
      dangerEdge: argb(palette.statusRed),
      dangerBanner: argb(palette.statusRedTint),
      dangerBannerInk: argb(palette.answerCardDestructiveText),
      dangerPointer: argb(palette.statusRed),
      tuiEdge: argb(palette.accentBlue),
      tuiBanner: argb(palette.skillTokenSurface),
      tuiBannerInk: argb(palette.skillToken),
      tuiPointer: argb(palette.accentBlue),
      formBand: argb(palette.bgPanel, 0.6),
      formLine: argb(palette.textMuted, 0.35),
      formTick: argb(palette.textMuted, 0.65),
      // Sits on the bare veil, where muted and secondary ink wash out.
      ringTitle: argb(palette.textPrimary),
      pill: argb(palette.sheetGroup),
      pillEdge: argb(palette.borderSubtle),
      pillInk: argb(palette.textPrimary),
      pillNextInk: argb(palette.textSecondary),
      pillDetail: argb(palette.textSecondary),
      halo: argb(palette.accentBlue, 0.3),
      crumbs: argb(palette.textMuted),
      pulse: argb(palette.accentBlue)
    },
    radii: {
      slot: radii.tile,
      card: radii.surface,
      // The preview and banner sit a row's padding inside the card.
      inset: concentricRadius(radii.surface, spacing.lg),
      key: radii.tile,
      pill: radii.tile,
      badge: radii.pill
    },
    textSizes: {
      slot: type.rowSubtitle.fontSize,
      badge: type.badge.fontSize,
      title: type.rowTitle.fontSize,
      lead: type.rowSubtitle.fontSize,
      detail: type.meta.fontSize,
      code: type.codeDense.fontSize,
      bannerLabel: type.badge.fontSize,
      bannerTitle: type.rowSubtitle.fontSize,
      bannerNote: type.meta.fontSize,
      hub: type.badge.fontSize,
      crumbs: type.badge.fontSize,
      ringTitle: type.badge.fontSize,
      key: type.tabLabel.fontSize,
      keyMark: type.rowTitle.fontSize,
      pill: type.meta.fontSize,
      pillActive: type.rowSubtitle.fontSize,
      pillDetail: type.badge.fontSize
    },
    weights: {
      regular: Number(type.body.fontWeight),
      strong: Number(type.badge.fontWeight)
    },
    monoFamily: codeFontFamily
  }
}
