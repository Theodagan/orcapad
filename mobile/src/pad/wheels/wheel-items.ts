import type { Tone, WheelItem } from '../../../modules/pocketdeck-pad/pad-protocol'
import type { WheelCopy } from './wheel-copy'

export type WheelSession = Readonly<{
  id: string
  agent: string
  agentName: string
  title: string
  project: string
  tone: Tone
  lastActivityAt: number
  offline: boolean
}>

export type WheelAsk = Readonly<{ question: string; session: WheelSession }>

const SESSIONS_SHOWN = 6
const BRANDS: ReadonlySet<string> = new Set(['claude', 'codex', 'opencode'])

function statusWord(tone: Tone, copy: WheelCopy): string {
  switch (tone) {
    case 'attention':
      return copy.waiting
    case 'error':
      return copy.failed
    case 'busy':
      return copy.working
    case 'ok':
      return copy.done
    case 'neutral':
      return copy.idle
  }
}

export function ago(at: number, now: number, copy: WheelCopy): string {
  const minutes = Math.floor((now - at) / 60_000)
  if (!(minutes >= 1)) {
    return copy.now
  }
  if (minutes < 60) {
    return copy.minutesAgo(minutes)
  }
  return minutes < 1440
    ? copy.hoursAgo(Math.floor(minutes / 60))
    : copy.daysAgo(Math.floor(minutes / 1440))
}

const note = (lead: string) => ({ lead })

function needsYouPreview(asks: readonly WheelAsk[], copy: WheelCopy): WheelItem['preview'] {
  const first = asks[0]
  return first
    ? {
        mark: 'dot',
        tone: 'attention',
        lead: `${first.session.project} · ${first.session.title}`,
        detail: first.question
      }
    : { detail: copy.nothingWaiting }
}

function sessionItem(session: WheelSession, now: number, copy: WheelCopy): WheelItem {
  const brand = BRANDS.has(session.agent) ? session.agent : null
  return {
    id: `go:session:${session.id}`,
    label: `${session.agentName} · ${session.title}`,
    kind: 'session',
    transient: true,
    preview: {
      mark: brand ? 'brand' : 'dot',
      ...(brand ? { glyph: brand } : {}),
      tone: session.tone,
      lead: session.project,
      detail: `${session.agentName} · ${statusWord(session.tone, copy)} · ${ago(session.lastActivityAt, now, copy)}`
    }
  }
}

export function goItems(input: {
  asks: readonly WheelAsk[]
  sessions: readonly WheelSession[]
  workspaces: readonly Readonly<{ project: string }>[]
  onSession: boolean
  focusMode: boolean
  now?: number
  copy: WheelCopy
}): WheelItem[] {
  const { asks, copy, now = Date.now(), sessions, workspaces } = input
  const working = sessions.filter((session) => session.tone === 'busy').length
  const project = workspaces[0]?.project
  const inProject = workspaces.filter((workspace) => workspace.project === project).length
  const badge = asks.length > 0 ? { badge: asks.length } : {}
  return [
    {
      id: 'go:needs-you',
      label: copy.needsYou,
      kind: 'shortcut',
      ...badge,
      preview: needsYouPreview(asks, copy),
      quick:
        asks.length > 0
          ? [
              { face: 'A', label: copy.nextWaiting },
              { face: 'X', label: copy.reviewRequests }
            ]
          : []
    },
    ...(input.onSession
      ? sessions
          .filter((session) => !session.offline)
          .slice(0, SESSIONS_SHOWN)
          .map((session) => sessionItem(session, now, copy))
      : []),
    {
      id: 'go:home',
      label: copy.home,
      kind: 'menu',
      ...badge,
      preview: { lead: copy.needCount(asks.length), detail: copy.workingCount(working) },
      quick: [
        { face: 'A', label: copy.lastSession },
        { face: 'X', label: copy.newWorkspace }
      ]
    },
    {
      id: 'go:workspaces',
      label: copy.workspaces,
      kind: 'menu',
      preview: project
        ? {
            mark: 'icon',
            glyph: 'folder',
            lead: project,
            detail: copy.workspaceCount(inProject)
          }
        : { detail: copy.noWorkspaces }
    },
    {
      id: 'go:settings',
      label: copy.settings,
      kind: 'menu',
      preview: note(copy.settingsSections),
      quick: [
        { face: 'A', label: copy.notifications },
        { face: 'B', label: copy.terminal },
        { face: 'X', label: copy.appearance }
      ]
    },
    {
      id: 'go:panel-left-quick',
      label: copy.panelQuick,
      kind: 'panel',
      preview: note(copy.panelQuickNote)
    },
    {
      id: 'go:panel-left-sessions',
      label: copy.panelSessions,
      kind: 'panel',
      preview: note(copy.panelSessionsNote)
    },
    {
      id: 'go:focus',
      label: input.focusMode ? copy.leaveFocusMode : copy.focusMode,
      kind: 'shortcut',
      preview: note(copy.focusModeNote)
    }
  ]
}

export function doItems(input: {
  asks: readonly WheelAsk[]
  onSession: boolean
  inTui: boolean
  requestFocused: boolean
  canCreateWorkspace: boolean
  copy: WheelCopy
}): WheelItem[] {
  const { copy } = input
  const notifications: WheelItem = {
    id: 'do:panel-left-needs',
    label: copy.notifications,
    kind: 'panel',
    ...(input.asks.length > 0 ? { badge: input.asks.length } : {}),
    preview: note(copy.notificationsNote)
  }
  const launch: WheelItem = {
    id: 'do:launch-agent',
    label: copy.launchAgent,
    kind: 'shortcut',
    opens: 'launch',
    preview: note(copy.launchAgentNote)
  }
  const newWorkspace: WheelItem[] = input.canCreateWorkspace
    ? [
        {
          id: 'do:new-workspace',
          label: copy.newWorkspace,
          kind: 'shortcut',
          exclusive: true,
          preview: note(copy.newWorkspaceNote)
        }
      ]
    : []
  if (!input.onSession) {
    return [notifications, launch, ...newWorkspace]
  }
  const tab = (id: string, label: string): WheelItem => ({
    id,
    label,
    kind: 'panel',
    preview: note(copy.panelRightNote)
  })
  return [
    launch,
    tab('do:panel-right-files', copy.files),
    tab('do:panel-right-source-control', copy.sourceControl),
    tab('do:panel-right-agent-history', copy.agentHistory),
    notifications,
    {
      id: 'do:review-session',
      label: copy.decisions,
      kind: 'shortcut',
      exclusive: true,
      ...(input.requestFocused ? { badge: 1 } : {}),
      preview: input.requestFocused
        ? { mark: 'dot', tone: 'attention', lead: copy.waiting }
        : { detail: copy.noRequest }
    },
    ...(input.inTui
      ? [
          {
            id: 'do:terminal-keys',
            label: copy.terminalKeys,
            kind: 'shortcut' as const,
            exclusive: true,
            preview: note(copy.terminalKeysNote)
          }
        ]
      : []),
    {
      id: 'do:stop-agent',
      label: copy.stopAgent,
      kind: 'shortcut',
      exclusive: true,
      preview: note(copy.stopAgentNote)
    },
    ...newWorkspace
  ]
}
