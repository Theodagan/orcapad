import type { PadContext, PadLocale } from '../../../modules/pocketdeck-pad/pad-protocol'
import type { PanelStoreState, PadPane } from '../panels/panel-store'
import type { PadWheels } from '../wheels/use-pad-wheels'

type ShownPanels = Pick<PanelStoreState, 'left' | 'right' | 'focus'>

/** The focused pane, counting only panels that are on screen. */
export function shownPane(panels: ShownPanels, onSession: boolean): PadPane {
  const { focus } = panels
  if (focus === 'left') {
    return panels.left.open ? 'left' : 'main'
  }
  return focus === 'right' && panels.right.open && onSession ? 'right' : 'main'
}

export function buildPadContext(input: {
  wheels: PadWheels
  panels: ShownPanels
  onSession: boolean
  hasTextTarget: boolean
  reduceMotion: boolean
  locale: PadLocale
}): PadContext {
  const { wheels, panels, onSession } = input
  const pane = shownPane(panels, onSession)
  const { left, right } = panels
  return {
    go: wheels.go,
    do: wheels.do,
    launch: wheels.launch,
    // Terminal and request chords belong to the main pane.
    inTui: wheels.inTui && pane === 'main',
    requestFocused: wheels.requestFocused && pane === 'main',
    hasTextTarget: input.hasTextTarget,
    panels: {
      left: { open: left.open, width: left.width },
      right: onSession ? { open: right.open, width: right.width } : null,
      focused: pane === 'main' ? null : pane
    },
    reduceMotion: input.reduceMotion,
    locale: input.locale
  }
}
