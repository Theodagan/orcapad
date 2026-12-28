import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { replaceEqualDeep } from '@tanstack/react-query'
import { pocketdeckPad } from '../../../modules/pocketdeck-pad'
import type {
  Face,
  LaunchData,
  PadIntent,
  Side,
  WheelItem
} from '../../../modules/pocketdeck-pad/pad-protocol'
import type { PadPageState } from '../page/page-agent-script'
import type { PadNotice } from '../notices/notice-journal'
import { useNoticeFeed } from '../notices/use-notice-feed'
import { usePadCopy } from '../panels/pad-copy'
import { usePadRoutes } from '../orca-port/open-route'
import { usePadCustomKeys } from '../orca-port/pad-custom-keys'
import { padAgentName } from '../orca-port/pad-agent-name'
import { usePadSessionRouteIsSure } from '../orca-port/pad-layout'
import { readPadRequest, type PadRequestRead } from '../orca-port/pad-request'
import { useSessionWorkspace } from '../orca-port/session-route'
import { usePadHostAgents } from '../orca-port/use-pad-host-agents'
import { usePadScreenTab, type PadScreen } from '../orca-port/use-pad-screen-tab'
import { usePadSessions, type PadSessions } from '../orca-port/use-pad-sessions'
import { launchData, launchPlaces } from './launch-data'
import { createSafetyLatch } from './safety-latch'
import { wheelArrangements } from './wheel-arrangement-store'
import { useWheelCopy } from './wheel-copy'
import { createWheelActions, type Summoned, type WheelEnvironment } from './wheel-actions'
import { doItems, goItems, type WheelSession } from './wheel-items'

/** Something the pad prepared and only A may carry out (SAFE-1). */
export type ArmedAction = Readonly<{
  id: string
  title: string
  detail: string
  /** It lets a destructive command run: shown, never a gate. */
  danger?: boolean
}>

export type PadWheelsInput = Readonly<{
  /** The main pane's Orca page; null on native screens. */
  page: PadPageState | null
  focusMode: boolean
  toggleFocusMode: () => void
  /** Something an agent or computer did that the user should hear of. */
  announce: (notice: PadNotice) => void
}>

/** Everything the wheels show and do. The controls feed it intents and never look inside. */
export type PadWheels = Readonly<{
  go: WheelItem[]
  do: WheelItem[]
  launch: LaunchData | null
  /** A terminal that takes input is on screen. */
  inTui: boolean
  /** The session on screen waits on a request the pad can answer. */
  requestFocused: boolean
  armed: ArmedAction | null
  /** A short result or refusal for the hint strip. */
  notice: string | null
  run: (id: string) => void
  quick: (id: string, face: Face) => void
  launchAgent: (launch: Extract<PadIntent, { type: 'wheel.launch' }>) => void
  /** X on a request: opens the decision wheel. */
  openDecisions: () => void
  armRequest: (decision: 'deny' | 'allowOnce') => void
  armStopAgent: () => void
  confirmArmed: () => void
  cancelArmed: () => void
  openTerminalKeys: (side: Side) => void
  sendTerminalKey: (key: 'esc' | 'enter') => void
  /** Shows the session's next or previous tab. */
  stepTab: (delta: 1 | -1) => void
}>

const NOTICE_MS = 3500

export function usePadWheels(input: PadWheelsInput): PadWheels {
  const { page, focusMode, toggleFocusMode, announce } = input
  const copy = useWheelCopy()
  const { hiddenEntriesShown } = usePadCopy()
  const data = usePadSessions()
  const routes = usePadRoutes()
  const workspace = useSessionWorkspace()
  const sure = usePadSessionRouteIsSure()
  const target = sure ? workspace : null
  const screen = usePadScreenTab(target, target ? data.links.get(target.hostId) : undefined)
  const tab = screen?.tab ?? null
  const customKeys = usePadCustomKeys()
  const onScreen =
    data.sessions.find(
      (session) => session.hostId === workspace?.hostId && session.paneKey === tab?.paneKey
    )?.id ?? null
  useNoticeFeed({ sessions: data.sessions, hosts: data.hosts, onScreen, announce })
  const [armed, setArmed] = useState<ArmedAction | null>(null)
  const [notice, setNotice] = useState<{ text: string } | null>(null)
  const [notify] = useState(() => (text: string) => setNotice({ text }))
  const [latch] = useState(() => createSafetyLatch({ onArmed: setArmed, onNotice: notify }))
  const summoned = useRef<Summoned | null>(null)

  const request = usePendingRequest(screen)
  const inTui = page?.inTerminal === true && tab?.kind === 'terminal'
  const requestFocused = request?.kind === 'request'
  const scope = tab?.key ?? null
  const pendingId = request?.kind === 'request' ? request.request.id : null
  // Unknown while the request is still being read.
  const pendingKnown = request !== undefined

  useEffect(() => {
    latch.retarget(scope)
    if (summoned.current && summoned.current.scope !== scope) {
      summoned.current = null
      pocketdeckPad?.summon(null)
    }
  }, [latch, scope])
  useEffect(() => {
    if (!pendingKnown) {
      return
    }
    latch.pendingRequest(pendingId)
    const wheel = summoned.current
    if (wheel?.kind === 'decision' && wheel.request.id !== pendingId) {
      summoned.current = null
      pocketdeckPad?.summon(null)
    }
  }, [latch, pendingId, pendingKnown])
  useEffect(
    () => () => {
      latch.cancel()
      pocketdeckPad?.summon(null)
    },
    [latch]
  )
  useEffect(
    () => wheelArrangements.onShownAll(() => notify(hiddenEntriesShown)),
    [notify, hiddenEntriesShown]
  )
  useEffect(() => {
    if (!notice) {
      return
    }
    const timer = setTimeout(() => setNotice(null), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  const env = useRef<WheelEnvironment | null>(null)
  useLayoutEffect(() => {
    env.current = {
      data,
      routes,
      hostId: workspace?.hostId ?? null,
      screen,
      unsureScreen: workspace !== null && !sure,
      page,
      customKeys,
      toggleFocusMode
    }
  })
  const [actions] = useState(() =>
    createWheelActions({ env: () => env.current!, latch, summoned, notify })
  )

  const sessions = useMemo(
    () => data.sessions.map((session) => wheelSession(session, copy.agent)),
    [data.sessions, copy]
  )
  const asks = useMemo(
    () =>
      data.asks.map((ask) => ({
        question: ask.question,
        session: wheelSession(ask.session, copy.agent)
      })),
    [data.asks, copy]
  )
  const places = useStable(launchPlaces(data.workspaces))
  const agents = usePadHostAgents(places, data.links)
  const onSession = workspace !== null
  const go = useStable(
    goItems({
      asks,
      sessions,
      workspaces: data.workspaces,
      onSession,
      focusMode,
      copy
    })
  )
  const doWheel = useStable(
    doItems({
      asks,
      onSession,
      inTui,
      requestFocused,
      canCreateWorkspace: data.connectedHostIds.length > 0,
      copy
    })
  )
  const launch = useStable(
    launchData(
      data.workspaces,
      agents,
      workspace
        ? { hostId: workspace.hostId, worktreeId: workspace.worktreeId, agent: tab?.agent ?? '' }
        : null
    )
  )

  return {
    go,
    do: doWheel,
    launch,
    inTui,
    requestFocused,
    armed,
    notice: notice?.text ?? null,
    ...actions
  }
}

/** What the tab on screen is asking; undefined while that is being read. */
function usePendingRequest(screen: PadScreen | null): PadRequestRead | undefined {
  const tab = screen?.tab ?? null
  const waiting = tab?.state === 'waiting' || tab?.state === 'blocked'
  const [read, setRead] = useState<{ key: string; result: PadRequestRead } | null>(null)
  const latest = useRef(screen)
  useLayoutEffect(() => {
    latest.current = screen
  })
  const key = tab?.key
  const stamp = tab?.stamp
  useEffect(() => {
    const now = latest.current
    if (!waiting || !key || !now?.tab) {
      setRead(null)
      return
    }
    let stale = false
    void readPadRequest(now, now.tab).then(
      (result) => !stale && setRead({ key, result }),
      () => !stale && setRead({ key, result: { kind: 'unanswerable' } })
    )
    return () => {
      stale = true
    }
  }, [key, stamp, waiting])
  if (!waiting) {
    return { kind: 'none' }
  }
  return read && read.key === key ? read.result : undefined
}

// Arrays are serialised to native on change, so an equal rebuild keeps its identity.
function useStable<T>(value: T): T {
  const [held, setHeld] = useState(value)
  const next = replaceEqualDeep(held, value)
  if (next !== held) {
    setHeld(() => next)
  }
  return next
}

function wheelSession(session: PadSessions['sessions'][number], unnamed: string): WheelSession {
  return { ...session, agentName: padAgentName(session.agent, unnamed) }
}
