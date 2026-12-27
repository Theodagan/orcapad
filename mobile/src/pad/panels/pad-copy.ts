// The pad carries its own words: adding them to Orca's catalogs would mean editing upstream files.
import type { PadLocale } from '../../../modules/pocketdeck-pad/pad-protocol'
import { padLocale, usePadLocale } from '../orca-port/pad-locale'
import { PAD_COPY_FR } from './pad-copy-fr'

const EN = {
  quickMenu: 'Menu',
  sessions: 'Sessions',
  needsYou: 'Needs you',
  files: 'Files',
  sourceControl: 'Source control',
  agentHistory: 'Agent history',
  workspacePanel: 'Workspace panel',
  home: 'Home',
  settings: 'Settings',
  workspaces: 'Workspaces',
  newWorkspace: 'New workspace',
  back: 'Back',
  closePanel: 'Close panel',
  noSessions: 'No sessions yet.',
  nothingWaiting: 'Nothing is waiting on you.',
  hintOpen: 'Open',
  hintSelect: 'Select',
  hintTabs: 'Tabs',
  hintMain: 'Main',
  hintTerminal: 'Terminal',
  hintScroll: 'Scroll',
  hintKeys: 'Keys',
  hintDecisions: 'Decisions',
  hintDecide: 'Deny · Allow',
  hintTuiKeys: 'TUI keys',
  hintEscEnter: 'Esc · Enter',
  hintFocus: 'Focus',
  hintBack: 'Back',
  hintConfirm: 'confirm',
  hintCancel: 'cancel',
  recent: 'Recent',
  nothingRecent: 'Nothing yet. What agents do while the app is open shows here.',
  showHiddenEntries: 'Show hidden wheel entries',
  hiddenEntriesShown: 'Every wheel entry is back.',
  noticeNeedsYou: (agent: string, title: string) => `${agent} needs you · ${title}`,
  noticeFinished: (agent: string, title: string) => `${agent} finished · ${title}`,
  noticeFailed: (agent: string, title: string) => `${agent} failed · ${title}`,
  noticeHostOffline: (host: string) => `${host} is offline`,
  noticeHostBack: (host: string) => `${host} is back online`,
  rowNeedsYou: 'Needs you',
  rowFinished: 'Finished',
  rowFailed: 'Failed',
  rowHostOffline: 'Offline',
  rowHostBack: 'Back online'
}

export type PadCopy = Readonly<typeof EN>

/** Read at call time; a component uses `usePadCopy` so a language change re-renders it. */
export function padCopy(locale: PadLocale = padLocale()): PadCopy {
  return locale === 'fr' ? PAD_COPY_FR : EN
}

export function usePadCopy(): PadCopy {
  return padCopy(usePadLocale())
}
