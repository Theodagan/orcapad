import { useResponsiveLayout } from '../../layout/responsive-layout'

/** On a wide layout the page moves between sessions without moving the app's route, so which
 *  session is on screen can't be known from here. */
export function usePadSessionRouteIsSure(): boolean {
  return !useResponsiveLayout().isWideLayout
}
export { SideSafeArea } from '../../layout/side-safe-area'
