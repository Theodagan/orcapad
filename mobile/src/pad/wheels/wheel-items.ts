import type { Tone, WheelItem } from '../../../modules/pocketdeck-pad/pad-protocol'
import { WHEEL_COPY } from './wheel-copy'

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
const STATUS: Record<Tone, string> = {
  attention: WHEEL_COPY.waiting,
  error: WHEEL_COPY.failed,
  busy: WHEEL_COPY.working,
  ok: WHEEL_COPY.done,
  neutral: WHEEL_COPY.idle
}

export function ago(at: number, now: number): string {
  const minutes = Math.floor((now - at) / 60_000)
  if (!(minutes >= 1)) {
    return 'now'
  }
  if (minutes < 60) {
    return `${minutes}m ago`
  }
  return minutes < 1440 ? `${Math.floor(minutes / 60)}h ago` : `${Math.floor(minutes / 1440)}d ago`
}

const note = (lead: string) => ({ lead })
const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`

function needsYouPreview(asks: readonly WheelAsk[]): WheelItem['preview'] {
  const first = asks[0]
  return first
    ? {
        mark: 'dot',
        tone: 'attention',
        lead: `${first.session.project} · ${first.session.title}`,
        detail: first.question
      }
    : { detail: WHEEL_COPY.nothingWaiting }
}

function sessionItem(session: WheelSession, now: number): WheelItem {
  const brand = BRANDS.has(session.agent) ? session.agent : null
  return {
    id: `go:session:${session.id}`,
    label: `${session.agentName} · ${session.title}`,
    kind: 'session',
    preview: {
      mark: brand ? 'brand' : 'dot',
      ...(brand ? { glyph: brand } : {}),
      tone: session.tone,
      lead: session.project,
      detail: `${session.agentName} · ${STATUS[session.tone]} · ${ago(session.lastActivityAt, now)}`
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
}): WheelItem[] {
  const { asks, now = Date.now(), sessions, workspaces } = input
  const working = sessions.filter((session) => session.tone === 'busy').length
  const project = workspaces[0]?.project
  const inProject = workspaces.filter((workspace) => workspace.project === project).length
  const badge = asks.length > 0 ? { badge: asks.length } : {}
  return [
    {
      id: 'go:needs-you',
      label: WHEEL_COPY.needsYou,
      kind: 'shortcut',
      ...badge,
      preview: needsYouPreview(asks),
      quick:
        asks.length > 0
          ? [
              { face: 'A', label: WHEEL_COPY.nextWaiting },
              { face: 'X', label: WHEEL_COPY.reviewRequests }
            ]
          : []
    },
    ...(input.onSession
      ? sessions
          .filter((session) => !session.offline)
          .slice(0, SESSIONS_SHOWN)
          .map((session) => sessionItem(session, now))
      : []),
    {
      id: 'go:home',
      label: WHEEL_COPY.home,
      kind: 'menu',
      ...badge,
      preview: { lead: `${asks.length} need you`, detail: `${working} working` },
      quick: [
        { face: 'A', label: WHEEL_COPY.lastSession },
        { face: 'X', label: WHEEL_COPY.newWorkspace }
      ]
    },
    {
      id: 'go:workspaces',
      label: WHEEL_COPY.workspaces,
      kind: 'menu',
      preview: project
        ? {
            mark: 'icon',
            glyph: 'folder',
            lead: project,
            detail: count(inProject, 'workspace')
          }
        : { detail: WHEEL_COPY.noWorkspaces }
    },
    {
      id: 'go:settings',
      label: WHEEL_COPY.settings,
      kind: 'menu',
      preview: note(WHEEL_COPY.settingsSections),
      quick: [
        { face: 'A', label: WHEEL_COPY.notifications },
        { face: 'B', label: WHEEL_COPY.terminal },
        { face: 'X', label: WHEEL_COPY.appearance }
      ]
    },
    {
      id: 'go:panel-left-quick',
      label: WHEEL_COPY.panelQuick,
      kind: 'panel',
      preview: note(WHEEL_COPY.panelQuickNote)
    },
    {
      id: 'go:panel-left-sessions',
      label: WHEEL_COPY.panelSessions,
      kind: 'panel',
      preview: note(WHEEL_COPY.panelSessionsNote)
    },
    {
      id: 'go:focus',
      label: input.focusMode ? WHEEL_COPY.leaveFocusMode : WHEEL_COPY.focusMode,
      kind: 'shortcut',
      preview: note(WHEEL_COPY.focusModeNote)
    }
  ]
}

export function doItems(input: {
  asks: readonly WheelAsk[]
  onSession: boolean
  inTui: boolean
  requestFocused: boolean
  canCreateWorkspace: boolean
}): WheelItem[] {
  const notifications: WheelItem = {
    id: 'do:panel-left-needs',
    label: WHEEL_COPY.notifications,
    kind: 'panel',
    ...(input.asks.length > 0 ? { badge: input.asks.length } : {}),
    preview: note(WHEEL_COPY.notificationsNote)
  }
  const launch: WheelItem = {
    id: 'do:launch-agent',
    label: WHEEL_COPY.launchAgent,
    kind: 'shortcut',
    opens: 'launch',
    preview: note(WHEEL_COPY.launchAgentNote)
  }
  const newWorkspace: WheelItem[] = input.canCreateWorkspace
    ? [
        {
          id: 'do:new-workspace',
          label: WHEEL_COPY.newWorkspace,
          kind: 'shortcut',
          exclusive: true,
          preview: note(WHEEL_COPY.newWorkspaceNote)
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
    preview: note(WHEEL_COPY.panelRightNote)
  })
  return [
    launch,
    tab('do:panel-right-files', WHEEL_COPY.files),
    tab('do:panel-right-source-control', WHEEL_COPY.sourceControl),
    tab('do:panel-right-agent-history', WHEEL_COPY.agentHistory),
    notifications,
    {
      id: 'do:review-session',
      label: WHEEL_COPY.decisions,
      kind: 'shortcut',
      exclusive: true,
      ...(input.requestFocused ? { badge: 1 } : {}),
      preview: input.requestFocused
        ? { mark: 'dot', tone: 'attention', lead: WHEEL_COPY.waiting }
        : { detail: WHEEL_COPY.noRequest }
    },
    ...(input.inTui
      ? [
          {
            id: 'do:terminal-keys',
            label: WHEEL_COPY.terminalKeys,
            kind: 'shortcut' as const,
            exclusive: true,
            preview: note(WHEEL_COPY.terminalKeysNote)
          }
        ]
      : []),
    {
      id: 'do:stop-agent',
      label: WHEEL_COPY.stopAgent,
      kind: 'shortcut',
      exclusive: true,
      preview: note(WHEEL_COPY.stopAgentNote)
    },
    ...newWorkspace
  ]
}
