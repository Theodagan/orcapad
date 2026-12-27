import { panelStore, type LeftTab, type RightTab } from '../panels/panel-store'
import type { PadSession } from '../orca-port/pad-sessions'
import type { WheelEnvironment } from './wheel-actions'
import { wheelCopy } from './wheel-copy'

/** The entries that only move around the app, and the ones that hand over to another action. */
export function createWheelNavigation({
  env,
  notify,
  openDecisions,
  openTerminalKeys,
  armStopAgent
}: {
  env: () => WheelEnvironment
  notify: (text: string) => void
  openDecisions: () => void
  openTerminalKeys: (side: 'left' | 'right') => void
  armStopAgent: () => void
}) {
  const show = (session: PadSession | undefined) => {
    if (!session || session.offline) {
      notify(wheelCopy().noSession)
      return
    }
    env().data.markRead(session.id)
    panelStore.setFocus('main')
    env().routes.openSession(session)
  }

  const showPanel = (side: 'left' | 'right') => {
    panelStore.setOpen(side, true)
    panelStore.setFocus(side)
  }
  const showLeft = (tab: LeftTab) => {
    panelStore.setLeftTab(tab)
    showPanel('left')
  }
  const showRight = (tab: RightTab) => {
    panelStore.setRightTab(tab)
    showPanel('right')
  }

  const newWorkspace = () => env().routes.openNewWorkspace(env().data.connectedHostIds)

  const commands: Record<string, () => void> = {
    'go:needs-you': () => {
      const ask = env().data.asks[0]
      if (ask) {
        show(ask.session)
      } else {
        notify(wheelCopy().nothingWaiting)
      }
    },
    'go:home': () => env().routes.openHome(),
    'go:workspaces': () => {
      const hostId = env().hostId ?? env().data.connectedHostIds[0]
      if (hostId) {
        env().routes.openWorkspaces(hostId)
      } else {
        notify(wheelCopy().noComputer)
      }
    },
    'go:settings': () => env().routes.openSettings(),
    'go:panel-left-quick': () => showLeft('quick'),
    'go:panel-left-sessions': () => showLeft('sessions'),
    'go:focus': () => env().toggleFocusMode(),
    'do:panel-left-needs': () => showLeft('needs-you'),
    'do:panel-right-files': () => showRight('files'),
    'do:panel-right-source-control': () => showRight('source-control'),
    'do:panel-right-agent-history': () => showRight('agent-history'),
    // Reached only when the form had nothing to offer.
    'do:launch-agent': () => notify(wheelCopy().noLaunch),
    'do:new-workspace': newWorkspace,
    'do:review-session': openDecisions,
    'do:terminal-keys': () => openTerminalKeys('right'),
    'do:stop-agent': armStopAgent
  }

  const quicks: Record<string, () => void> = {
    // The one waiting longest; the entry itself opens the most recent.
    'go:needs-you A': () => show(env().data.asks.at(-1)?.session),
    'go:needs-you X': () => showLeft('needs-you'),
    'go:home A': () =>
      show(
        env()
          .data.sessions.filter((session) => !session.offline)
          .sort((a, b) => b.lastActivityAt - a.lastActivityAt)[0]
      ),
    'go:home X': newWorkspace,
    'go:settings A': () => env().routes.openSettingsPage('notifications'),
    'go:settings B': () => env().routes.openSettingsPage('terminal-settings'),
    'go:settings X': () => env().routes.openSettingsPage('appearance-settings')
  }

  return {
    commands,
    quicks,
    openSession: (id: string) => show(env().data.sessions.find((session) => session.id === id))
  }
}
