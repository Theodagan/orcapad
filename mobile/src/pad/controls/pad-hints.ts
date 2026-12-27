import type { WheelEditStatus } from '../../../modules/pocketdeck-pad/pad-protocol'
import type { PadCopy } from '../panels/pad-copy'
import type { PadPane } from '../panels/panel-store'
import type { ArmedAction } from '../wheels/use-pad-wheels'
import type { WheelCopy } from '../wheels/wheel-copy'

export type HintState = Readonly<{
  pane: PadPane
  inTui: boolean
  requestFocused: boolean
  hasTextTarget: boolean
  overTerminal: boolean
  armed: ArmedAction | null
  notice: string | null
  copy: PadCopy
  edit: WheelEditStatus
  wheelCopy: WheelCopy
}>

export type HintLine = Readonly<{
  kind: 'armed' | 'danger' | 'notice' | 'bindings'
  text: string
}>

const hint = (glyphs: string, label: string) => `${glyphs} ${label}`

/** The bindings that are valid now, or what takes their place. */
export function padHintLine(state: HintState): HintLine {
  const { armed, copy, edit, notice, pane, wheelCopy } = state
  if (armed) {
    const answer = `${hint('A', copy.hintConfirm)} · ${hint('B', copy.hintCancel)}`
    // The strip is one line: a command's line breaks would cut it there.
    const what = `${armed.title} · ${armed.detail.replace(/\s+/g, ' ')}   ${answer}`
    return armed.danger
      ? { kind: 'danger', text: `${wheelCopy.destructive} · ${what}` }
      : { kind: 'armed', text: what }
  }
  const undo = edit.undo === null ? null : hint('Y+X', wheelCopy.undo)
  if (edit.wheel === 'editing') {
    if (edit.hideRefused) {
      return { kind: 'notice', text: wheelCopy.hideRefused }
    }
    const keys = [
      hint('↑ ↓', wheelCopy.editMove),
      hint('A', edit.pinned ? wheelCopy.editUnpin : wheelCopy.editPin),
      hint('X', wheelCopy.editHide),
      hint('B', wheelCopy.editDone),
      ...(undo ? [undo, wheelCopy.hiddenEntry(edit.undo!)] : [])
    ]
    return { kind: 'bindings', text: keys.join('  ·  ') }
  }
  if (notice) {
    return { kind: 'notice', text: notice }
  }
  // Over an open wheel Y+X edits instead.
  if (undo && edit.wheel === null) {
    return { kind: 'notice', text: `${wheelCopy.hiddenEntry(edit.undo!)}  ·  ${undo}` }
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
  if (edit.wheel === 'editable') {
    hints.unshift(hint('Y+X', wheelCopy.editStart))
  }
  return { kind: 'bindings', text: hints.join('  ·  ') }
}
