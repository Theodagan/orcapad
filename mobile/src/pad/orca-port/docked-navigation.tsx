import {
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  type ContextType,
  type ReactNode
} from 'react'
import { RoutingQueueApiContext } from 'expo-router/build/global-state/routingQueueContext'
import { NavigationContext } from 'expo-router/react-navigation'
import { isDockableHref } from './docked-page-hrefs'

type RoutingApi = NonNullable<ContextType<typeof RoutingQueueApiContext>>
type Navigation = NonNullable<ContextType<typeof NavigationContext>>

export type DockedNavigationEvents = {
  onBack: () => void
  onOpen: (href: string, replace: boolean) => void
}

/**
 * Gives a shell outside the navigator its own router. Every `useRouter()` call below enqueues through
 * this, so the page's Back and in-workspace pushes move the dock; anything else goes to the app as usual.
 * The navigation object is the dock's too: it is "focused", for Back and native handoffs, only while the
 * dock has the pad's focus.
 */
export function DockedNavigation({
  hostId,
  isFocused,
  events,
  children
}: {
  hostId: string
  isFocused: () => boolean
  events: DockedNavigationEvents
  children: ReactNode
}) {
  const routing = useContext(RoutingQueueApiContext)
  const navigation = useContext(NavigationContext)
  const latest = useRef({ isFocused, events })
  useLayoutEffect(() => {
    latest.current = { isFocused, events }
  })

  const dockRouting = useMemo(
    (): RoutingApi | undefined =>
      routing && {
        ...routing,
        enqueue: (intent) => {
          if (intent.type === 'ACTION') {
            const { type } = intent.payload.action
            if (type === 'GO_BACK' || type === 'POP' || type === 'POP_TO_TOP') {
              latest.current.events.onBack()
              return
            }
          }
          if (intent.type === 'NAVIGATE_TO_HREF') {
            const { href, options } = intent.payload
            if (options.event !== 'POP_TO' && isDockableHref(href, hostId)) {
              latest.current.events.onOpen(href, options.event === 'REPLACE')
              return
            }
          }
          routing.enqueue(intent)
        }
      },
    [routing, hostId]
  )

  const dockNavigation = useMemo(
    (): Navigation | undefined =>
      navigation &&
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the overrides keep the shapes the shell calls; the rest is the real navigation object.
      ({
        ...navigation,
        isFocused: () => latest.current.isFocused(),
        // A screen's options and parent swipe are not the dock's to change.
        setOptions: () => {},
        getParent: () => undefined,
        // Focus effects run once on mount and clean up on unmount, whatever pane has focus.
        addListener: (type: string, listener: () => void) => {
          if (type === 'focus') {
            listener()
          }
          return () => {}
        }
      } as unknown as Navigation),
    [navigation]
  )

  return (
    <RoutingQueueApiContext.Provider value={dockRouting}>
      <NavigationContext.Provider value={dockNavigation}>{children}</NavigationContext.Provider>
    </RoutingQueueApiContext.Provider>
  )
}
