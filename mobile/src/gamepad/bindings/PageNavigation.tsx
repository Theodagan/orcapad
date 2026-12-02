import { useEffect, useState } from 'react'
import { usePathname } from 'expo-router'
import { useController } from '../controller-provider'
import { activatePageFocus, movePageFocus } from '../focus/page-focus-navigation'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'

export function PageNavigation(): React.ReactNode {
  const { connected, registerFocusTarget } = useController()
  const pathname = usePathname()
  const t = useMobileTranslation()
  const [unreachable, setUnreachable] = useState(false)
  useEffect(() => {
    setUnreachable(false)
    document.querySelector('[data-controller-focus]')?.removeAttribute('data-controller-focus')
  }, [pathname, connected])
  useEffect(() => {
    if (!connected) {
      return
    }
    return registerFocusTarget({
      id: 'page-navigation',
      priority: -2,
      accepts: new Set(['move-selection', 'move-horizontal', 'confirm']),
      handle: (intent) => {
        const handled =
          intent.kind === 'confirm'
            ? activatePageFocus()
            : intent.kind === 'move-selection' || intent.kind === 'move-horizontal'
              ? movePageFocus(intent.direction)
              : false
        setUnreachable(!handled)
      }
    })
  }, [connected, registerFocusTarget])
  return (
    <>
      <style>
        {'[data-controller-focus]:focus{outline:2px solid var(--foreground);outline-offset:-2px}'}
      </style>
      {connected && unreachable ? (
        <div role="status">
          {t('controller.page.unreachable', 'No controller action on this screen')}
        </div>
      ) : null}
    </>
  )
}
