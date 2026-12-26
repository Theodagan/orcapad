import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { TextInput } from 'react-native'
import type { PocketdeckPad } from '../../../modules/pocketdeck-pad'
import { padPageScript, type PadPageState } from '../page/page-agent-script'

export type PageStates = Readonly<{
  main: PadPageState | null
  docked: PadPageState | null
  /** A native text field has focus. */
  nativeText: boolean
}>

const REFRESH_MS = 1000
// Reads that found no page before the slow refresh rests; long enough for one to load.
const EMPTY_READS = 10

function parse(json: string | null): PadPageState | null {
  try {
    const state: PadPageState | null = json === null ? null : JSON.parse(json)
    return state
  } catch {
    return null
  }
}

/** What the shown page says of itself. Reads never overlap. */
export function usePageState(
  pad: PocketdeckPad,
  { foreground, readDocked }: { foreground: boolean; readDocked: boolean }
): { pages: PageStates; refresh: () => void } {
  const [pages, setPages] = useState<PageStates>({ main: null, docked: null, nativeText: false })
  const latest = useRef({ readDocked, text: JSON.stringify(pages) })
  const reading = useRef(false)
  const again = useRef(false)
  const empty = useRef(0)
  useLayoutEffect(() => {
    latest.current.readDocked = readDocked
  })

  const read = useCallback(async (): Promise<void> => {
    if (reading.current) {
      again.current = true
      return
    }
    reading.current = true
    do {
      again.current = false
      const ask = (target: 'main' | 'docked') =>
        pad.runInPage(target, padPageScript.state()).then(parse, () => null)
      const main = await ask('main')
      const docked = latest.current.readDocked ? await ask('docked') : null
      empty.current = main || docked ? 0 : empty.current + 1
      const next = { main, docked, nativeText: !!TextInput.State.currentlyFocusedInput() }
      const text = JSON.stringify(next)
      if (text !== latest.current.text) {
        latest.current.text = text
        setPages(next)
      }
    } while (again.current)
    reading.current = false
  }, [pad])

  const refresh = useCallback(() => {
    empty.current = 0
    void read()
  }, [read])

  useEffect(() => {
    if (!foreground) {
      return
    }
    refresh()
    const timer = setInterval(() => {
      if (empty.current < EMPTY_READS) {
        void read()
      }
    }, REFRESH_MS)
    return () => clearInterval(timer)
  }, [foreground, read, refresh])

  return { pages, refresh }
}
