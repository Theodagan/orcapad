import { Alert } from 'react-native'
import type { BridgeInitRoute } from '../bridge/protocol/bridge-init-route'
import type { BridgeClearableRouteParam } from '../bridge/page-lifecycle/bridge-route-update'
import type { Translate } from '../../i18n/mobile-i18n'
import { botLinkUpdateNeededLine } from '../../bots/bot-link-copy'

/** Unsupported item navigation leaves the document alive and consumes only that request. */
export function reportPageRouteRefusal(
  issue: string,
  args: {
    route: BridgeInitRoute
    clear: (param: BridgeClearableRouteParam, value: string) => void
    updateNeeded: () => void
    documentFailed: () => void
  }
): void {
  if (issue !== 'bot-item-links-unsupported') {
    args.documentFailed()
    return
  }
  for (const param of ['paneKey', 'botItem'] as const) {
    const value = args.route.params?.[param]
    if (value !== undefined) {
      args.clear(param, value)
    }
  }
  args.updateNeeded()
}

/** The screen's own refusal alert, lifted here so the shell screen stays under its line cap. */
export function alertRouteRefusalUpdateNeeded(args: {
  t: Translate
  computerName: string
  uiLocale: string
}): () => void {
  return () =>
    Alert.alert(
      args.t('bots.link.openFailed', 'Couldn’t open this link'),
      botLinkUpdateNeededLine(args.t, [args.computerName], args.uiLocale)
    )
}
