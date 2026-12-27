import { Keyboard, TextInput } from 'react-native'
import type { PocketdeckPad } from '../../../modules/pocketdeck-pad'
import { padPageScript } from '../page/page-agent-script'
import { leftCursor } from '../panels/left-cursor'
import { panelStore, type LeftTab, type RightTab } from '../panels/panel-store'
import type { PadWheels } from '../wheels/use-pad-wheels'
import type { PadCommand, PageTarget } from './pad-router'
import type { PadScroll } from './pad-scroll'

export type PadCommandPorts = Readonly<{
  pad: PocketdeckPad
  wheels: PadWheels
  scroll: PadScroll
  goBack: () => void
  /** Height of a pane in dp, the unit of scroll speed. */
  height: number
}>

const LEFT_TABS: readonly LeftTab[] = ['quick', 'sessions', 'needs-you', 'recent']
const RIGHT_TABS: readonly RightTab[] = ['files', 'source-control', 'agent-history']
// A full pull moves two pane heights a second, as Pocketdeck does.
const PANES_PER_SECOND = 2
const NATIVE_END_DP = 100_000

function cycled<T>(items: readonly T[], current: T, delta: number): T {
  return items[(items.indexOf(current) + delta + items.length) % items.length]!
}

function refocusNativeText(): void {
  const input = TextInput.State.currentlyFocusedInput()
  if (input) {
    // Focusing a focused field shows nothing; leaving it first raises the keyboard.
    TextInput.State.blurTextInput(input)
    TextInput.State.focusTextInput(input)
  }
}

type WheelCommand = Extract<
  PadCommand,
  {
    type:
      | 'confirmArmed'
      | 'cancelArmed'
      | 'runWheelItem'
      | 'quickWheelItem'
      | 'launch'
      | 'openDecisions'
      | 'armRequest'
      | 'armStopAgent'
      | 'terminalKeys'
      | 'terminalKey'
  }
>
type PanelCommand = Extract<
  PadCommand,
  {
    type:
      | 'leftMove'
      | 'leftEnd'
      | 'leftRun'
      | 'leftTab'
      | 'rightTab'
      | 'focusPane'
      | 'setPanel'
      | 'panelWidth'
  }
>

const PANEL_COMMANDS: ReadonlySet<PadCommand['type']> = new Set<PanelCommand['type']>([
  'leftMove',
  'leftEnd',
  'leftRun',
  'leftTab',
  'rightTab',
  'focusPane',
  'setPanel',
  'panelWidth'
])

function isPanelCommand(command: PadCommand): command is PanelCommand {
  return PANEL_COMMANDS.has(command.type)
}

const WHEEL_COMMANDS: ReadonlySet<PadCommand['type']> = new Set<WheelCommand['type']>([
  'confirmArmed',
  'cancelArmed',
  'runWheelItem',
  'quickWheelItem',
  'launch',
  'openDecisions',
  'armRequest',
  'armStopAgent',
  'terminalKeys',
  'terminalKey'
])

function isWheelCommand(command: PadCommand): command is WheelCommand {
  return WHEEL_COMMANDS.has(command.type)
}

function runWheelCommand(command: WheelCommand, wheels: PadWheels): void {
  switch (command.type) {
    case 'confirmArmed':
      return wheels.confirmArmed()
    case 'cancelArmed':
      return wheels.cancelArmed()
    case 'runWheelItem':
      return wheels.run(command.id)
    case 'quickWheelItem':
      return wheels.quick(command.id, command.face)
    case 'launch':
      return wheels.launchAgent(command.launch)
    case 'openDecisions':
      return wheels.openDecisions()
    case 'armRequest':
      return wheels.armRequest(command.decision)
    case 'armStopAgent':
      return wheels.armStopAgent()
    case 'terminalKeys':
      return wheels.openTerminalKeys(command.side)
    case 'terminalKey':
      return wheels.sendTerminalKey(command.key)
  }
}

function runPanelCommand(command: PanelCommand): void {
  switch (command.type) {
    case 'leftMove':
      return leftCursor.move(command.delta)
    case 'leftEnd':
      return leftCursor.end()
    case 'leftRun':
      return leftCursor.run()
    case 'leftTab':
      return panelStore.setLeftTab(cycled(LEFT_TABS, panelStore.read().left.tab, command.delta))
    case 'rightTab':
      return panelStore.setRightTab(cycled(RIGHT_TABS, panelStore.read().right.tab, command.delta))
    case 'focusPane':
      return panelStore.setFocus(command.pane)
    case 'setPanel':
      return panelStore.setOpen(command.side, command.open)
    case 'panelWidth':
      return panelStore.setWidth(command.side, command.width)
  }
}

/** Carries out one command. */
export async function runPadCommand(command: PadCommand, ports: PadCommandPorts): Promise<void> {
  const { pad, wheels, scroll } = ports
  if (isPanelCommand(command)) {
    return runPanelCommand(command)
  }
  if (isWheelCommand(command)) {
    return runWheelCommand(command, wheels)
  }
  const inPage = (target: PageTarget, script: string) => pad.runInPage(target, script)
  switch (command.type) {
    case 'pageMove': {
      const moved = await inPage(command.target, padPageScript.move(command.dir))
      if (moved === null && command.target === 'main') {
        await pad.moveNativeFocus(command.dir)
      }
      return
    }
    case 'pageActivate': {
      const pressed = await inPage(command.target, padPageScript.activate())
      const native = pressed === null && command.target === 'main'
      if (native && (await pad.activateNativeFocus()) === 'text-field') {
        refocusNativeText()
      }
      return
    }
    case 'pageSecondary':
      await inPage(command.target, padPageScript.secondary())
      return
    case 'pageRelease':
      await inPage('main', padPageScript.release())
      return
    case 'pageTab':
      if (
        (await inPage(command.target, padPageScript.tab(command.delta))) !== 'true' &&
        command.target === 'main'
      ) {
        wheels.stepTab(command.delta)
      }
      return
    case 'pageJump': {
      const { where } = command
      const jumped = await inPage(command.target, padPageScript.jump(where))
      if (jumped === null && command.target === 'main') {
        const page = ports.height * 0.8
        await pad.scrollNativeBy(where === 'end' ? NATIVE_END_DP : where === 'next' ? page : -page)
      }
      return
    }
    case 'dismissDialog': {
      const dismissed = await inPage(command.target, padPageScript.dismissDialog())
      if (dismissed !== 'true') {
        await runPadCommand(command.otherwise, ports)
      }
      return
    }
    case 'toggleKeys': {
      if (!command.show) {
        Keyboard.dismiss()
        await pad.setKeyboard(command.target, false)
        return
      }
      if ((await inPage(command.target, padPageScript.focusText())) === 'true') {
        await pad.setKeyboard(command.target, true)
      } else {
        refocusNativeText()
      }
      return
    }
    case 'toggleFocusMode':
      return panelStore.setFocusMode(!panelStore.read().focusMode)
    case 'back':
      return ports.goBack()
    case 'scroll': {
      const sign = command.dir === 'up' ? -1 : 1
      const velocity = sign * command.pull * PANES_PER_SECOND * ports.height
      return scroll.scroll(command.dir, command.target, velocity)
    }
    case 'scrollStop':
      return scroll.release(command.dir)
  }
}
