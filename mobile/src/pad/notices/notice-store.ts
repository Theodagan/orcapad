import { useSyncExternalStore } from 'react'
import {
  EMPTY_NOTICE_STATE,
  observe,
  type NoticeResult,
  type NoticeSnapshot,
  type PadNotice
} from './notice-journal'

// In memory only: the journal lasts as long as the app's process.
let state = EMPTY_NOTICE_STATE
const listeners = new Set<() => void>()

export const noticeStore = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  journal: (): readonly PadNotice[] => state.journal,
  observe(snapshot: NoticeSnapshot): NoticeResult {
    const before = state.journal
    const result = observe(state, snapshot)
    state = result.state
    if (state.journal !== before) {
      listeners.forEach((listener) => listener())
    }
    return result
  },
  /** Keeps the journal and forgets what was seen, so the next observation only seeds. */
  reseed(): void {
    state = { ...EMPTY_NOTICE_STATE, journal: state.journal, made: state.made }
  }
}

export function useNoticeJournal(): readonly PadNotice[] {
  return useSyncExternalStore(noticeStore.subscribe, noticeStore.journal)
}
