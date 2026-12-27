import type { PadCopy } from '../panels/pad-copy'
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
  copy: PadCopy
}>

export type HintLine = Readonly<{ kind: 'armed' | 'notice' | 'bindings'; text: string }>

const hint = (glyphs: string, label: string) => `${glyphs} ${label}`

/** The bindings that are valid now, or what takes their place. */
export function padHintLine(state: HintState): HintLine {
  const { armed, copy, notice, pane } = state
  if (armed) {
    const answer = `${hint('A', copy.hintConfirm)} · ${hint('B', copy.hintCancel)}`
    return { kind: 'armed', text: `${armed.title} · ${armed.detail}   ${answer}` }
  }
  if (notice) {
    return { kind: 'notice', text: notice }
  }
  const scroll = hint('L2 R2', copy.hintScroll)
  const back = hint('Y+B', copy.hintBack)
  const keys = state.hasTextTarget ? [hint('Start', copy.hintKeys)] : []
  let hints: string[]
  if (pane !== 'main') {
    hints = [
      hint('A', pane === 'left' ? copy.hintOpen : copy.hintSelect),
      hint('L1 R1', copy.hintTabs),
      hint('B', copy.hintMain),
      scroll,
      back
    ]
  } else if (state.requestFocused) {
    hints = [
      hint('A', copy.hintSelect),
      hint('X', copy.hintDecisions),
      hint('Y+L2 R2', copy.hintDecide),
      scroll,
      back
    ]
  } else if (state.inTui) {
    hints = [...keys, hint('X', copy.hintTuiKeys), hint('Y+L2 R2', copy.hintEscEnter), scroll, back]
  } else {
    hints = [
      hint('A', copy.hintSelect),
      ...keys,
      ...(state.overTerminal ? [hint('B', copy.hintTerminal)] : []),
      scroll,
      hint('Select', copy.hintFocus),
      back
    ]
  }
  return { kind: 'bindings', text: hints.join('  ·  ') }
}
