import { pocketdeckPad } from '../../../modules/pocketdeck-pad'
import type { PadPageState } from '../page/page-agent-script'
import type { usePadRoutes } from '../orca-port/open-route'
import type { PadCustomKey } from '../orca-port/pad-custom-keys'
import { padAgentName } from '../orca-port/pad-agent-name'
import { canStopFromPad, stopPadAgent } from '../orca-port/pad-agent-stop'
import { readPadRequest, type PadRequest } from '../orca-port/pad-request'
import { readScreenTab, readTabBeside, type PadScreenTab } from '../orca-port/pad-screen-tab'
import { sendPadTerminalBytes } from '../orca-port/pad-terminal-input'
import type { PadScreen } from '../orca-port/use-pad-screen-tab'
import type { PadSessions } from '../orca-port/use-pad-sessions'
import { armedDecision, armedStop } from './armed-actions'
import { isDestructiveRequest } from './request-risk'
import type { SafetyLatch } from './safety-latch'
import { ENTER, ESCAPE, terminalKeyBytes, terminalKeyItems } from './terminal-keys'
import type { PadWheels } from './use-pad-wheels'
import { wheelCopy } from './wheel-copy'
import { createWheelLaunch } from './wheel-launch'
import { createWheelNavigation } from './wheel-navigation'

export type WheelEnvironment = Readonly<{
  data: PadSessions
  routes: ReturnType<typeof usePadRoutes>
  /** The session on screen's workspace id and host, when there is one. */
  hostId: string | null
  screen: PadScreen | null
  /** A session is routed but the layout can't say it is the one shown. */
  unsureScreen: boolean
  page: PadPageState | null
  customKeys: readonly PadCustomKey[]
  toggleFocusMode: () => void
}>

/** The wheel TypeScript summoned, and the screen it was summoned for. */
export type Summoned =
  | { kind: 'decision'; scope: string; request: PadRequest }
  | { kind: 'tui'; scope: string; customKeys: readonly PadCustomKey[] }

type Deps = Readonly<{
  env: () => WheelEnvironment
  latch: SafetyLatch
  summoned: { current: Summoned | null }
  notify: (text: string) => void
}>

type Target = { screen: PadScreen; tab: PadScreenTab }

export type WheelActions = Pick<
  PadWheels,
  | 'run'
  | 'quick'
  | 'launchAgent'
  | 'openDecisions'
  | 'armRequest'
  | 'armStopAgent'
  | 'confirmArmed'
  | 'cancelArmed'
  | 'openTerminalKeys'
  | 'sendTerminalKey'
  | 'stepTab'
>

export function createWheelActions({ env, latch, summoned, notify }: Deps): WheelActions {
  let typing: Promise<void> = Promise.resolve()
  const noScreen = (otherwise: string) => (env().unsureScreen ? wheelCopy().wideLayout : otherwise)

  // The tab is read again and must be the one being watched; anything else is not sure enough.
  const freshTarget = async (): Promise<Target | null> => {
    const screen = env().screen
    const watched = screen?.tab?.key
    if (!screen || !watched) {
      return null
    }
    const tab = await readScreenTab(screen.client, screen.workspace)
    return tab && tab.key === watched && env().screen?.tab?.key === watched ? { screen, tab } : null
  }

  const readRequest = async (): Promise<PadRequest | null> => {
    const target = await freshTarget()
    if (!target) {
      return null
    }
    const read = await readPadRequest(target.screen, target.tab)
    const stillThere = env().screen?.tab?.key === target.tab.key
    return read.kind === 'request' && stillThere ? read.request : null
  }

  /** The pending request on screen, or the words for why there is none to answer. */
  const answerableRequest = async (): Promise<{ target: Target; request: PadRequest } | string> => {
    const target = await freshTarget()
    if (!target) {
      return noScreen(wheelCopy().openSessionFirst)
    }
    const read = await readPadRequest(target.screen, target.tab)
    if (read.kind !== 'request') {
      return read.kind === 'none' ? wheelCopy().noRequest : wheelCopy().openSessionToAnswer
    }
    return { target, request: read.request }
  }

  const openDecisions = () => {
    void answerableRequest().then(
      (found) => {
        if (typeof found === 'string') {
          notify(found)
          return
        }
        const { target, request } = found
        summoned.current = { kind: 'decision', scope: target.tab.key, request }
        const danger = isDestructiveRequest(request)
        pocketdeckPad?.summon({
          kind: 'decision',
          side: 'right',
          title: request.title,
          // The banner's line has no room for who asks as well as the warning.
          note: danger
            ? wheelCopy().destructiveNote
            : wheelCopy().decisionNote(padAgentName(target.tab.agent, wheelCopy().agent)),
          ...(danger ? { danger: wheelCopy().destructive } : {}),
          items: request.options.map((option, index) => ({
            id: `decision:${index}`,
            label: option.label,
            kind: 'shortcut',
            exclusive: true,
            preview: request.detail ? { lead: request.detail, mono: true } : { lead: request.title }
          }))
        })
      },
      () => notify(wheelCopy().unreadable)
    )
  }

  const chooseDecision = (index: number) => {
    const wheel = summoned.current
    if (wheel?.kind !== 'decision' || wheel.scope !== env().screen?.tab?.key) {
      notify(wheelCopy().requestChanged)
      return
    }
    const option = wheel.request.options[index]
    if (option) {
      void latch.arm(async () => armedDecision(wheel.request, option.key, readRequest))
    }
  }

  const armStopAgent = () => {
    void latch.arm(async () => {
      const target = await freshTarget()
      if (!target) {
        return noScreen(wheelCopy().openSessionFirst)
      }
      if (target.tab.state !== 'working') {
        return wheelCopy().noAgentToStop
      }
      if (!canStopFromPad(target.screen, target.tab)) {
        return wheelCopy().openSessionToStop
      }
      const name = [padAgentName(target.tab.agent, wheelCopy().agent), target.screen.workspace.name]
        .filter(Boolean)
        .join(' · ')
      return armedStop(
        target.tab,
        name,
        async () => (await freshTarget())?.tab ?? null,
        (tab) => stopPadAgent(target.screen, tab)
      )
    })
  }

  const type = (bytes: string, scope: string | undefined) => {
    // Keys keep their order, and each one checks the target again when its turn comes.
    typing = typing
      .then(async () => {
        const target = env().page?.inTerminal ? await freshTarget() : null
        if (target?.tab.kind !== 'terminal' || target.tab.key !== scope) {
          notify(noScreen(wheelCopy().noTerminal))
          return
        }
        const refused = await sendPadTerminalBytes(target.screen, target.tab.handle, bytes)
        if (refused) {
          notify(refused)
        }
      })
      .catch(() => notify(wheelCopy().noTerminal))
  }

  // Orca lists a session's tabs in a sheet, so the page has no strip to step through.
  const stepTab = (delta: 1 | -1) => {
    const screen = env().screen
    if (!screen) {
      return
    }
    const { client, workspace } = screen
    void readTabBeside(client, workspace, delta).then(
      (paneKey) => {
        if (!paneKey) {
          notify(wheelCopy().onlyTab)
        } else if (env().screen?.workspace === workspace) {
          env().routes.openSession({
            hostId: workspace.hostId,
            worktreeId: workspace.worktreeId,
            workspaceName: workspace.name ?? '',
            ...(workspace.executionHost ? { executionHost: workspace.executionHost } : {}),
            paneKey
          })
        }
      },
      () => notify(wheelCopy().unreadable)
    )
  }

  const openTerminalKeys: PadWheels['openTerminalKeys'] = (side) => {
    const tab = env().screen?.tab
    if (!env().page?.inTerminal || tab?.kind !== 'terminal') {
      notify(noScreen(wheelCopy().noTerminal))
      return
    }
    const { customKeys } = env()
    summoned.current = { kind: 'tui', scope: tab.key, customKeys }
    pocketdeckPad?.summon({
      kind: 'tui',
      side,
      title: side === 'left' ? wheelCopy().keysLeft : wheelCopy().keysRight,
      note: wheelCopy().keysNote,
      items: terminalKeyItems(side, customKeys)
    })
  }

  const { commands, quicks, openSession } = createWheelNavigation({
    env,
    notify,
    openDecisions,
    openTerminalKeys,
    armStopAgent
  })

  return {
    run: (id) => {
      if (id.startsWith('decision:')) {
        chooseDecision(Number(id.slice('decision:'.length)))
        return
      }
      if (id.startsWith('tui-key:')) {
        const wheel = summoned.current
        const bytes = wheel?.kind === 'tui' ? terminalKeyBytes(id, wheel.customKeys) : null
        if (wheel?.kind === 'tui' && bytes !== null) {
          type(bytes, wheel.scope)
        }
        return
      }
      if (id.startsWith('go:session:')) {
        openSession(id.slice('go:session:'.length))
        return
      }
      commands[id]?.()
    },
    quick: (id, face) => quicks[`${id} ${face}`]?.(),
    launchAgent: createWheelLaunch({ env, notify }),
    openDecisions,
    armRequest: (decision) => {
      void latch.arm(async () => {
        const found = await answerableRequest()
        if (typeof found === 'string') {
          return found
        }
        const matches = found.request.options.filter((option) => option.decision === decision)
        return matches.length === 1
          ? armedDecision(found.request, matches[0]!.key, readRequest)
          : null
      })
    },
    armStopAgent,
    confirmArmed: () => void latch.confirm(),
    cancelArmed: () => latch.cancel(),
    openTerminalKeys,
    stepTab,
    sendTerminalKey: (key) => type(key === 'esc' ? ESCAPE : ENTER, env().screen?.tab?.key)
  }
}
