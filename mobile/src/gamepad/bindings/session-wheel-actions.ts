import type { WheelActionBinding, WheelMenuBinding } from '../wheel/wheel-registry'
import { DO_ACTION_IDS, VIEW_ACTION_IDS } from './wheel-action-ids'

/**
 * The DO wheel's session-owned slots (`012`, `013`): what a hand can do to the tab in front of it.
 * GO's shell-owned Back, New, Focus, Pages and Settings stay where they are; everything here needs
 * a session, so the session registers it and nothing else can.
 *
 * `do.view` is a menu, not an action: its four entries are built from whoever registered them when
 * the wheel opens, so the menu and the dial can never disagree about what is available.
 */
export type SessionWheelOptions = {
  /** Opens the app's own new-tab drawer, which is how an agent is launched from a session. */
  readonly canLaunchAgent: boolean
  readonly onLaunchAgent: () => void
  /** The tab that Close would end, absent when nothing is open. */
  readonly canCloseTab: boolean
  readonly onCloseTab: () => void
  /** Reveals the shortcut row and points the pad at it. */
  readonly canShowKeys: boolean
  readonly onShowKeys: () => void
  /** The text-entry strip: shown, or asked for and on its way. */
  readonly keyboardShown: boolean
  readonly onToggleKeyboard: () => void
  readonly focusMode: boolean
  readonly onToggleFocusMode: () => void
  readonly shortcutsHidden: boolean
  readonly onToggleShortcuts: () => void
  readonly inputVisible: boolean
  readonly onToggleInput: () => void
}

function toggleAction(args: {
  readonly id: string
  readonly on: boolean
  readonly label: string
  readonly run: () => void
}): WheelActionBinding {
  return {
    id: args.id,
    label: args.on ? `${args.label} · on` : args.label,
    availability: 'available',
    run: args.run
  }
}

export function sessionWheelActions(options: SessionWheelOptions): readonly WheelActionBinding[] {
  return [
    {
      id: DO_ACTION_IDS.launch,
      label: 'Launch agent',
      availability: options.canLaunchAgent ? 'available' : 'unavailable',
      reason: 'Cannot open a new tab here',
      run: options.onLaunchAgent
    },
    {
      id: DO_ACTION_IDS.close,
      label: 'Close tab',
      availability: options.canCloseTab ? 'available' : 'unavailable',
      reason: 'No tab to close',
      run: options.onCloseTab
    },
    {
      id: DO_ACTION_IDS.keys,
      label: 'Keys',
      availability: options.canShowKeys ? 'available' : 'unavailable',
      reason: 'No terminal here',
      run: options.onShowKeys
    },
    {
      id: DO_ACTION_IDS.keyboard,
      label: options.keyboardShown ? 'Hide keyboard' : 'Keyboard',
      availability: 'available',
      run: options.onToggleKeyboard
    },
    toggleAction({
      id: VIEW_ACTION_IDS.focusMode,
      on: options.focusMode,
      label: 'Focus',
      run: options.onToggleFocusMode
    }),
    toggleAction({
      id: VIEW_ACTION_IDS.shortcuts,
      on: !options.shortcutsHidden,
      label: 'Shortcuts',
      run: options.onToggleShortcuts
    }),
    toggleAction({
      id: VIEW_ACTION_IDS.input,
      on: options.inputVisible,
      label: 'Input',
      run: options.onToggleInput
    })
  ]
}

const VIEW_MENU_IDS = [
  VIEW_ACTION_IDS.focusMode,
  VIEW_ACTION_IDS.shortcuts,
  VIEW_ACTION_IDS.input
] as const

/**
 * `do.view`: the session's own view toggles as a second wheel. Built from the same registrations
 * the dial holds, so a toggle cannot say one thing on View ▸ and another in the wheel.
 */
export function viewWheelMenu(actions: readonly WheelActionBinding[]): WheelMenuBinding {
  return {
    id: DO_ACTION_IDS.view,
    label: 'View',
    availability: 'available',
    menu: () =>
      VIEW_MENU_IDS.flatMap((id) => {
        const binding = actions.find((action) => action.id === id)
        return binding === undefined
          ? []
          : [
              {
                id: binding.id,
                label: binding.label,
                availability: binding.availability,
                run: binding.run
              }
            ]
      })
  }
}
