import { describe, expect, it } from 'vitest'
import type { PadIntent } from '../../../modules/pocketdeck-pad/pad-protocol'
import { PadRouter, type RouterState } from './pad-router'

const idle: RouterState = {
  pane: 'main',
  onSession: true,
  leftOpen: false,
  rightOpen: false,
  focusMode: false,
  armed: null,
  inTui: false,
  requestFocused: true,
  keyboardVisible: false
}
const armed: RouterState = { ...idle, armed: { id: 'allow', title: 'Allow', detail: 'rm' } }
const press: PadIntent = { type: 'act.primary' }
const confirmations = (commands: { type: string }[]) =>
  commands.filter((command) => command.type === 'confirmArmed').length

describe('an armed action', () => {
  it('takes one A as its confirmation, which nothing else sees, and only once', () => {
    const router = new PadRouter()
    expect(router.route(press, armed)).toEqual([{ type: 'confirmArmed' }])
    expect(router.route(press, armed)).toEqual([])
  })

  it('is not confirmed by a press routed before it appeared', () => {
    const router = new PadRouter()
    expect(confirmations(router.route(press, idle))).toBe(0)
    expect(confirmations(router.route(press, armed))).toBe(1)
  })

  it.each<PadIntent>([
    { type: 'nav.back' },
    { type: 'act.dismiss' },
    { type: 'nav.move', dir: 'down' },
    { type: 'act.secondary' },
    { type: 'item.next' },
    { type: 'wheel.run', id: 'x' },
    { type: 'panel.focus', side: 'left' }
  ])('is cancelled by $type, and a following A cannot confirm it', (intent) => {
    const router = new PadRouter()
    expect(router.route(intent, armed)[0]).toEqual({ type: 'cancelArmed' })
    expect(router.route(press, armed)).toEqual([])
  })
})
