import { requireOptionalNativeModule, type EventSubscription } from 'expo-modules-core'
import type { DialTheme } from './dial-theme'
import type {
  Arrangements,
  Direction,
  PadContext,
  PadDevices,
  PadIntent,
  PadWheel,
  SummonedWheel
} from './pad-protocol'

export * from './dial-theme'
export * from './pad-protocol'

export type PageTarget = 'main' | 'docked'

type NativePad = {
  isAvailable: () => boolean
  start: () => boolean
  stop: () => void
  setContext: (context: string) => void
  setTheme: (theme: string) => void
  arrange: (arrangements: string) => void
  summon: (wheel: string | null) => void
  setImmersive: (enabled: boolean) => Promise<boolean>
  runInPage: (target: PageTarget, script: string) => Promise<string | null>
  moveNativeFocus: (direction: Direction) => Promise<string>
  activateNativeFocus: () => Promise<string>
  scrollNativeBy: (deltaDp: number) => Promise<string>
  /** Shows or hides the soft keyboard; showing types into `target`'s focused field. */
  setKeyboard: (target: PageTarget, shown: boolean) => Promise<void>
  pressBack: () => Promise<void>
  deleteWordBefore: () => Promise<boolean>
  addListener: {
    (event: 'onPadIntent', listener: (intent: PadIntent) => void): EventSubscription
    (event: 'onPadDevices', listener: (payload: PadDevices) => void): EventSubscription
    (event: 'onPadWheel', listener: (payload: PadWheel) => void): EventSubscription
  }
}

export type PocketdeckPad = Omit<NativePad, 'setContext' | 'setTheme' | 'arrange' | 'summon'> & {
  setTheme: (theme: DialTheme) => void
  setContext: (context: PadContext) => void
  /** Loads the stored arrangement; the core owns it from then on. */
  arrange: (arrangements: Arrangements) => void
  summon: (wheel: SummonedWheel | null) => void
}

const native = requireOptionalNativeModule<NativePad>('PocketdeckPad')

/** Null on iOS, web, and a build whose core cannot load. */
export const pocketdeckPad: PocketdeckPad | null = native?.isAvailable()
  ? {
      isAvailable: () => native.isAvailable(),
      start: () => native.start(),
      stop: () => native.stop(),
      setContext: (context) => native.setContext(JSON.stringify(context)),
      setTheme: (theme) => native.setTheme(JSON.stringify(theme)),
      arrange: (arrangements) => native.arrange(JSON.stringify(arrangements)),
      summon: (wheel) => native.summon(wheel && JSON.stringify(wheel)),
      setImmersive: (enabled) => native.setImmersive(enabled),
      /** Resolves the script's value as JSON text, or null when no Orca page is shown. */
      runInPage: (target, script) => native.runInPage(target, script),
      moveNativeFocus: (direction) => native.moveNativeFocus(direction),
      activateNativeFocus: () => native.activateNativeFocus(),
      scrollNativeBy: (deltaDp) => native.scrollNativeBy(deltaDp),
      setKeyboard: (target, shown) => native.setKeyboard(target, shown),
      pressBack: () => native.pressBack(),
      deleteWordBefore: () => native.deleteWordBefore(),
      addListener: native.addListener.bind(native)
    }
  : null
