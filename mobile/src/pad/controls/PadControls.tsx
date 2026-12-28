import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useWindowDimensions } from 'react-native'
import { usePathname } from 'expo-router'
import type { PocketdeckPad } from '../../../modules/pocketdeck-pad'
import type { PadIntent, WheelEditStatus } from '../../../modules/pocketdeck-pad/pad-protocol'
import { useAnnouncement, useAnnouncementText } from '../notices/use-announcement'
import { usePadRoutes } from '../orca-port/open-route'
import { usePadLocale } from '../orca-port/pad-locale'
import { useSessionWorkspace } from '../orca-port/session-route'
import { padPageScript } from '../page/page-agent-script'
import { leftCursor } from '../panels/left-cursor'
import { padCopyIn } from '../panels/pad-copy'
import { panelStore, usePanelStore } from '../panels/panel-store'
import { usePadWheels } from '../wheels/use-pad-wheels'
import { wheelArrangements } from '../wheels/wheel-arrangement-store'
import { wheelCopyIn } from '../wheels/wheel-copy'
import { HintStrip } from './HintStrip'
import { runPadCommand } from './pad-command-runner'
import { buildPadContext, shownPane } from './pad-context'
import { padEvents } from './pad-events'
import { padHintLine } from './pad-hints'
import { PadRouter } from './pad-router'
import { PadScroll } from './pad-scroll'
import { useForeground, useKeyboardShown, useReduceMotion } from './use-pad-environment'
import { usePageState } from './use-page-state'

const toggleFocusMode = () => panelStore.setFocusMode(!panelStore.read().focusMode)

const NO_EDIT: WheelEditStatus = { wheel: null, pinned: false, undo: null, hideRefused: false }

function createScroll(pad: PocketdeckPad): PadScroll {
  return new PadScroll({
    page: (target, speed) =>
      pad
        .runInPage(target, speed ? padPageScript.scroll(speed) : padPageScript.scrollStop())
        .catch(() => null),
    native: (delta) => void pad.scrollNativeBy(delta),
    list: leftCursor.scrollBy,
    frame: requestAnimationFrame,
    cancelFrame: cancelAnimationFrame,
    every: (ms, callback) => {
      const timer = setInterval(callback, ms)
      return () => clearInterval(timer)
    }
  })
}

/** Everything a pad does, mounted only while one is attached. Draws the hint strip. */
export function PadControls({ pad }: { pad: PocketdeckPad }) {
  const left = usePanelStore((state) => state.left)
  const right = usePanelStore((state) => state.right)
  const focus = usePanelStore((state) => state.focus)
  const focusMode = usePanelStore((state) => state.focusMode)
  const panels = { left, right, focus }
  const workspace = useSessionWorkspace()
  const onSession = workspace !== null
  const routes = usePadRoutes()
  const pathname = usePathname()
  const { height } = useWindowDimensions()
  const foreground = useForeground()
  const reduceMotion = useReduceMotion()
  const locale = usePadLocale()
  const keyboardShown = useKeyboardShown()
  const pane = shownPane(panels, onSession)
  const { pages, refresh } = usePageState(pad, { foreground, readDocked: pane === 'right' })
  const [announcement, announce] = useAnnouncement()
  const wheels = usePadWheels({
    page: pages.main,
    focusMode,
    toggleFocusMode,
    announce
  })
  const [edit, setEdit] = useState(NO_EDIT)
  const editing = edit.wheel === 'editing' || edit.undo !== null
  // The user's own action, what it armed and an edit all come before an announcement.
  const news = useAnnouncementText(
    announcement,
    !!wheels.armed || !!wheels.notice || editing,
    announce,
    padCopyIn(locale)
  )
  const notice = wheels.notice ?? news
  const [router] = useState(() => new PadRouter())
  const [scroll] = useState(() => createScroll(pad))
  const hasTextTarget =
    pane === 'right'
      ? !!pages.docked?.hasTextTarget
      : pane === 'main' && (!!pages.main?.hasTextTarget || pages.nativeText)

  const latest = useRef({ wheels, onSession, keyboardShown, height, routes, foreground })
  useLayoutEffect(() => {
    latest.current = { wheels, onSession, keyboardShown, height, routes, foreground }
  })

  const onIntent = useCallback(
    (intent: PadIntent) => {
      // State, not commands: taken in the background too, and they neither disarm nor re-read.
      if (intent.type === 'wheel.arranged') {
        void wheelArrangements.save(intent.arrangements)
        return
      }
      if (intent.type === 'wheel.edit') {
        setEdit(intent.status)
        return
      }
      const now = latest.current
      if (!now.foreground) {
        return
      }
      const store = panelStore.read()
      const commands = router.route(intent, {
        pane: shownPane(store, now.onSession),
        onSession: now.onSession,
        leftOpen: store.left.open,
        rightOpen: store.right.open,
        focusMode: store.focusMode,
        armed: now.wheels.armed,
        inTui: now.wheels.inTui,
        requestFocused: now.wheels.requestFocused,
        keyboardVisible: now.keyboardShown
      })
      const ports = {
        pad,
        wheels: now.wheels,
        scroll,
        goBack: now.routes.goBack,
        height: now.height
      }
      // Started in one turn, so the page receives them in order.
      const done = commands.map((command) => runPadCommand(command, ports))
      // A pull reports many times a second; its release reads instead.
      if (intent.type !== 'scroll') {
        void Promise.allSettled(done).then(refresh)
      }
    },
    [pad, router, scroll, refresh]
  )

  useEffect(() => {
    const unsubscribe = padEvents.subscribe({
      intent: onIntent,
      wheel: ({ open }) => {
        if (open) {
          refresh()
        }
      }
    })
    return () => unsubscribe()
  }, [onIntent, refresh])

  const sent = useRef('')
  useEffect(() => {
    const context = buildPadContext({
      wheels,
      panels,
      onSession,
      hasTextTarget,
      reduceMotion,
      locale
    })
    const text = JSON.stringify(context)
    if (text !== sent.current) {
      sent.current = text
      pad.setContext(context)
    }
  })

  useEffect(() => refresh(), [refresh, pathname])
  // A scroll never outlives the pane, screen or app state it began in.
  useEffect(() => () => scroll.interrupt(), [scroll, pane, pathname, foreground])
  // A release while backgrounded is never heard.
  useEffect(() => {
    if (foreground) {
      scroll.unblock()
    }
  }, [scroll, foreground])
  useEffect(() => {
    if (!foreground) {
      latest.current.wheels.cancelArmed()
    }
  }, [foreground])
  // Losing the pad drops what was armed and gives the screen back.
  useEffect(
    () => () => {
      latest.current.wheels.cancelArmed()
      panelStore.setFocusMode(false)
      panelStore.setStripAlert(false)
    },
    []
  )
  useEffect(() => {
    if (!onSession && panelStore.read().focus === 'right') {
      panelStore.setFocus('main')
    }
  }, [onSession])
  useEffect(() => {
    if (!focusMode) {
      return
    }
    void pad.setImmersive(true)
    return () => void pad.setImmersive(false)
  }, [pad, focusMode])

  const alert = !!wheels.armed || !!notice || editing
  useLayoutEffect(() => panelStore.setStripAlert(alert), [alert])

  if (focusMode && !alert) {
    return null
  }
  return (
    <HintStrip
      line={padHintLine({
        pane,
        inTui: wheels.inTui,
        requestFocused: wheels.requestFocused,
        hasTextTarget,
        overTerminal: !!pages.main?.overTerminal,
        armed: wheels.armed,
        notice,
        copy: padCopyIn(locale),
        edit,
        wheelCopy: wheelCopyIn(locale)
      })}
    />
  )
}
