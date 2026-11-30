import { isMenuBinding, type WheelMenuEntry, type WheelBinding } from './wheel-registry'
import { LOADING_MENU, menuPageKey, parseMenuKey, type MenuView } from './wheel-menu'

/**
 * Fetching a second-level wheel's entries. The list is built by its surface when the wheel opens,
 * so it can be late: this keeps the "Loading…" state, ignores a load a newer one replaced, and
 * never lets a failure look like an empty menu.
 */
export type MenuLoader = (key: string) => void

export function createMenuLoader(args: {
  readonly lookup: (bindingId: string) => WheelBinding | null
  readonly menus: Map<string, MenuView>
  /** Per-menu token, so only the latest load may settle it. */
  readonly tokens: Map<string, number>
  /** Called after a menu settles: the hook re-locks and redraws from where the stick already is. */
  readonly onSettled: (key: string) => void
}): MenuLoader {
  return (key) => {
    const { base, page } = parseMenuKey(key)
    const binding = args.lookup(base)
    // A later page reuses what the first one loaded.
    if (page > 1 || binding === null || !isMenuBinding(binding)) {
      return
    }
    const token = (args.tokens.get(base) ?? 0) + 1
    args.tokens.set(base, token)
    const settle = (menu: MenuView): void => {
      if (args.tokens.get(base) !== token) {
        return
      }
      args.menus.set(base, menu)
      args.onSettled(key)
    }
    const ready = (entries: readonly WheelMenuEntry[]): MenuView => ({
      status: 'ready',
      entries,
      message: entries.length === 0 ? 'Nothing here' : null
    })
    args.menus.set(base, LOADING_MENU)
    try {
      const result = binding.menu()
      if ('then' in result) {
        result.then(
          (entries) => settle(ready(entries)),
          () => settle({ status: 'error', entries: [], message: 'Could not load' })
        )
      } else {
        settle(ready(result))
      }
    } catch {
      settle({ status: 'error', entries: [], message: 'Could not load' })
    }
  }
}

export { menuPageKey }
