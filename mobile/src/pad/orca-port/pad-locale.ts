import { useSyncExternalStore } from 'react'
import type { PadLocale } from '../../../modules/pocketdeck-pad/pad-protocol'
import { getMobileUiLocale, subscribeMobileUiLanguage } from '../../i18n/mobile-i18n'

/** The pad speaks French when Orca's UI does, English otherwise. */
export function padLocale(): PadLocale {
  return getMobileUiLocale() === 'fr' ? 'fr' : 'en'
}

export function usePadLocale(): PadLocale {
  return useSyncExternalStore(subscribeMobileUiLanguage, padLocale, padLocale)
}
