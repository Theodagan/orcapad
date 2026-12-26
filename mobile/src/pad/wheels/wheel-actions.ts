import { pocketdeckPad } from '../../../modules/pocketdeck-pad'
import type { PadPageState } from '../page/page-agent-script'
import type { usePadRoutes } from '../orca-port/open-route'
import { padAgentName } from '../orca-port/pad-agent-name'
import { canStopFromPad, stopPadAgent } from '../orca-port/pad-agent-stop'
import { readPadRequest, type PadRequest } from '../orca-port/pad-request'
import { readScreenTab, readTabBeside, type PadScreenTab } from '../orca-port/pad-screen-tab'
import { sendPadTerminalBytes } from '../orca-port/pad-terminal-input'
import type { PadScreen } from '../orca-port/use-pad-screen-tab'
import type { PadSessions } from '../orca-port/use-pad-sessions'
import { armedDecision, armedStop } from './armed-actions'
import type { SafetyLatch } from './safety-latch'
import { ENTER, ESCAPE, terminalKeyBytes, terminalKeyItems } from './terminal-keys'
import type { PadWheels } from './use-pad-wheels'
import { WHEEL_COPY } from './wheel-copy'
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
  toggleFocusMode: () => void
}>

/** The wheel TypeScript summoned, and the screen it was summoned for. */
export type Summoned =
  | { kind: 'decision'; scope: string; request: PadRequest }
  | { kind: 'tui'; scope: string }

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
  const noScreen = (otherwise: string) => (env().unsureScreen ? WHEEL_COPY.wideLayout : otherwise)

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
      return noScreen(WHEEL_COPY.openSessionFirst)
    }
    const read = await readPadRequest(target.screen, target.tab)
    if (read.kind !== 'request') {
      return read.kind === 'none' ? WHEEL_COPY.noRequest : WHEEL_COPY.openSessionToAnswer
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
        pocketdeckPad?.summon({
          kind: 'decision',
          side: 'right',
          title: request.title,
          note: `${padAgentName(target.tab.agent)} asks · only this request's decisions`,
          items: request.options.map((option, index) => ({
            id: `decision:${index}`,
            label: option.label,
            kind: 'shortcut',
            exclusive: true,
            preview: request.detail ? { lead: request.detail, mono: true } : { lead: request.title }
          }))
        })
      },
      () => notify(WHEEL_COPY.unreadable)
    )
  }

  const chooseDecision = (index: number) => {
    const wheel = summoned.current
    if (wheel?.kind !== 'decision' || wheel.scope !== env().screen?.tab?.key) {
      notify(WHEEL_COPY.requestChanged)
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
        return noScreen(WHEEL_COPY.openSessionFirst)
      }
      if (target.tab.state !== 'working') {
        return WHEEL_COPY.noAgentToStop
      }
      if (!canStopFromPad(target.screen, target.tab)) {
        return WHEEL_COPY.openSessionToStop
      }
      const name = [padAgentName(target.tab.agent), target.screen.workspace.name]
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
          notify(noScreen(WHEEL_COPY.noTerminal))
          return
        }
        const refused = await sendPadTerminalBytes(target.screen, target.tab.handle, bytes)
        if (refused) {
          notify(refused)
        }
      })
      .catch(() => notify(WHEEL_COPY.noTerminal))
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
          notify(WHEEL_COPY.onlyTab)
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
      () => notify(WHEEL_COPY.unreadable)
    )
  }

  const openTerminalKeys: PadWheels['openTerminalKeys'] = (side) => {
    const tab = env().screen?.tab
    if (!env().page?.inTerminal || tab?.kind !== 'terminal') {
      notify(noScreen(WHEEL_COPY.noTerminal))
      return
    }
    summoned.current = { kind: 'tui', scope: tab.key }
    pocketdeckPad?.summon({
      kind: 'tui',
      side,
      title: side === 'left' ? WHEEL_COPY.keysLeft : WHEEL_COPY.keysRight,
      note: WHEEL_COPY.keysNote,
      items: terminalKeyItems(side)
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
      const [group, first, second] = id.split(':')
      if (group === 'decision') {
        chooseDecision(Number(first))
        return
      }
      if (group === 'tui-key') {
        const bytes = terminalKeyBytes(id)
        const wheel = summoned.current
        if (bytes !== null && second !== undefined && wheel?.kind === 'tui') {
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
