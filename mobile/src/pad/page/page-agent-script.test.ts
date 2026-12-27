// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { padPageScript } from './page-agent-script'

// happy-dom has no layout, so each element is given the box it would have.
function place(id: string, left: number, top: number, width: number, height: number): HTMLElement {
  const element = document.getElementById(id)
  if (!element) {
    throw new Error(`no #${id}`)
  }
  element.getBoundingClientRect = () => new DOMRect(left, top, width, height)
  return element
}

function scrollable(element: HTMLElement, scrollHeight: number, clientHeight: number): void {
  element.style.overflowY = 'auto'
  Object.defineProperty(element, 'scrollHeight', { value: scrollHeight })
  Object.defineProperty(element, 'clientHeight', { value: clientHeight })
}

function run(script: string): unknown {
  return window.eval(script)
}

const focused = (): string | undefined => document.querySelector('[data-orcapad-focus]')?.id

beforeEach(() => {
  document.body.innerHTML = ''
  Reflect.deleteProperty(window, '__orcapad')
  document.elementFromPoint = () => null
})

describe('page spatial focus', () => {
  it('reaches a clipped control going down, never going sideways', () => {
    document.body.innerHTML = `<div id="list"><button id="a">a</button><button id="below">b</button>
      <button id="aside">c</button></div>`
    const list = place('list', 0, 0, 400, 100)
    scrollable(list, 500, 100)
    place('a', 0, 10, 80, 40)
    place('below', 0, 200, 80, 40)
    place('aside', 100, 200, 80, 40)
    run(padPageScript.move('down'))
    expect(focused()).toBe('a')
    run(padPageScript.move('right'))
    expect(focused()).toBe('a')
    run(padPageScript.move('down'))
    expect(focused()).toBe('below')
  })

  it('prefers a control in line over a nearer diagonal one', () => {
    document.body.innerHTML = `<button id="from">f</button><button id="diagonal">d</button>
      <button id="inline">i</button>`
    place('from', 0, 100, 80, 40)
    place('diagonal', 90, 20, 80, 40)
    place('inline', 300, 100, 80, 40)
    run(padPageScript.move('down'))
    run(padPageScript.move('down'))
    expect(focused()).toBe('from')
    run(padPageScript.move('right'))
    expect(focused()).toBe('inline')
  })

  it('stays inside an open dialog', () => {
    document.body.innerHTML = `<button id="outside">o</button>
      <div id="sheet" role="dialog"><button id="inside">i</button></div>`
    place('outside', 0, 0, 80, 40)
    place('sheet', 0, 100, 300, 200)
    place('inside', 0, 120, 80, 40)
    run(padPageScript.move('down'))
    run(padPageScript.move('up'))
    expect(focused()).toBe('inside')
  })
})

describe('page scroll target', () => {
  it('takes the area around the focus, else the largest one', () => {
    document.body.innerHTML = `<div id="big"></div><div id="small"><button id="row">r</button></div>`
    const big = place('big', 0, 0, 600, 600)
    const small = place('small', 700, 0, 100, 100)
    scrollable(big, 2000, 600)
    scrollable(small, 900, 100)
    place('row', 700, 10, 80, 40)
    run(padPageScript.move('down'))
    run(padPageScript.jump('end'))
    expect([big.scrollTop > 0, small.scrollTop > 0]).toEqual([false, true])
    document.getElementById('row')?.remove()
    small.scrollTop = 0
    run(padPageScript.jump('end'))
    expect([big.scrollTop > 0, small.scrollTop > 0]).toEqual([true, false])
  })
})

it('leaves the terminal only for the cursor, never for what a touch focused', () => {
  document.body.innerHTML = `<div id="term" class="xterm"></div><button id="esc">Esc</button>`
  place('term', 0, 0, 600, 300)
  const button = place('esc', 0, 320, 80, 40)
  let presses = 0
  button.addEventListener('click', () => presses++)
  button.focus()
  run(padPageScript.activate())
  expect([run(padPageScript.state()), presses]).toMatchObject([{ inTerminal: true }, 0])
  run(padPageScript.move('down'))
  run(padPageScript.activate())
  expect([run(padPageScript.state()), presses]).toMatchObject([{ inTerminal: false }, 1])
  run(padPageScript.release())
  expect(run(padPageScript.state())).toMatchObject({ inTerminal: true })
})
