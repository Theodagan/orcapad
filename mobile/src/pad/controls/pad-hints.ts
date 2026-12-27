import { PAD_COPY } from '../panels/pad-copy'
import type { PadPane } from '../panels/panel-store'
import type { ArmedAction } from '../wheels/use-pad-wheels'

export type HintState = Readonly<{
  pane: PadPane
  inTui: boolean
  requestFocused: boolean
  hasTextTarget: boolean
  overTerminal: boolean
  armed: ArmedAction | null
  notice: string | null
}>

export type HintLine = Readonly<{ kind: 'armed' | 'notice' | 'bindings'; text: string }>

const hint = (glyphs: string, label: string) => `${glyphs} ${label}`

/** The bindings that are valid now, or what takes their place. */
export function padHintLine(state: HintState): HintLine {
  const { armed, notice, pane } = state
  if (armed) {
    const answer = `${hint('A', PAD_COPY.hintConfirm)} · ${hint('B', PAD_COPY.hintCancel)}`
    return { kind: 'armed', text: `${armed.title} · ${armed.detail}   ${answer}` }
  }
  if (notice) {
    return { kind: 'notice', text: notice }
  }
  const scroll = hint('L2 R2', PAD_COPY.hintScroll)
  const back = hint('Y+B', PAD_COPY.hintBack)
  const keys = state.hasTextTarget ? [hint('Start', PAD_COPY.hintKeys)] : []
  let hints: string[]
  if (pane !== 'main') {
    hints = [
      hint('A', pane === 'left' ? PAD_COPY.hintOpen : PAD_COPY.hintSelect),
      hint('L1 R1', PAD_COPY.hintTabs),
      hint('B', PAD_COPY.hintMain),
      scroll,
      back
    ]
  } else if (state.requestFocused) {
    hints = [
      hint('A', PAD_COPY.hintSelect),
      hint('X', PAD_COPY.hintDecisions),
      hint('Y+L2 R2', PAD_COPY.hintDecide),
      scroll,
      back
    ]
  } else if (state.inTui) {
    hints = [
      ...keys,
      hint('X', PAD_COPY.hintTuiKeys),
      hint('Y+L2 R2', PAD_COPY.hintEscEnter),
      scroll,
      back
    ]
  } else {
    hints = [
      hint('A', PAD_COPY.hintSelect),
      ...keys,
      ...(state.overTerminal ? [hint('B', PAD_COPY.hintTerminal)] : []),
      scroll,
      hint('Select', PAD_COPY.hintFocus),
      back
    ]
  }
  return { kind: 'bindings', text: hints.join('  ·  ') }
}
