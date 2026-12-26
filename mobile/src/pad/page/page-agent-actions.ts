/** Page-side source: pressing, long-pressing and dismissing what the pad points at. */
export const PAGE_AGENT_ACTIONS_SOURCE = String.raw`
// The deepest element at the control's centre, as a finger would hit it.
function pressPoint(el) {
  var r = el.getBoundingClientRect()
  var x = r.left + r.width / 2, y = r.top + r.height / 2
  var hit = document.elementFromPoint ? document.elementFromPoint(x, y) : null
  return { target: hit && el.contains(hit) ? hit : el, x: x, y: y }
}

function pointer(at, type, held) {
  var init = { bubbles: true, cancelable: true, composed: true, clientX: at.x, clientY: at.y, button: 0,
    buttons: held ? 1 : 0, pointerId: 1, pointerType: 'mouse', isPrimary: true }
  var Kind = type.indexOf('pointer') === 0 && window.PointerEvent ? window.PointerEvent : window.MouseEvent
  return at.target.dispatchEvent(new Kind(type, init))
}

function activate() {
  var el = current()
  if (!el) return false
  drawFocus(el)
  if (el.focus) el.focus({ preventScroll: true })
  var at = pressPoint(el)
  pointer(at, 'pointerdown', true)
  pointer(at, 'mousedown', true)
  pointer(at, 'pointerup', false)
  pointer(at, 'mouseup', false)
  pointer(at, 'click', false)
  return true
}

function secondary() {
  var el = current()
  if (!el) return false
  var at = pressPoint(el)
  var unhandled = at.target.dispatchEvent(new window.MouseEvent('contextmenu',
    { bubbles: true, cancelable: true, clientX: at.x, clientY: at.y, button: 2 }))
  if (unhandled) {
    // Nothing took the context menu, so hold as a finger does; no click follows a long press.
    pointer(at, 'pointerdown', true)
    pointer(at, 'mousedown', true)
    window.setTimeout(function () {
      pointer(at, 'pointerup', false)
      pointer(at, 'mouseup', false)
    }, 650)
  }
  return true
}

function closeControl(dialog) {
  var found = dialog.querySelectorAll(SELECTOR)
  for (var i = 0; i < found.length; i++) {
    var name = (found[i].getAttribute('aria-label') || found[i].textContent || '').trim()
    if (/^(close|dismiss|cancel|fermer|ignorer|annuler)\b/i.test(name) || name === '✕' || name === '×') return found[i]
  }
  return null
}

function dismiss() {
  var dialog = openDialog()
  var target = document.activeElement || document.body
  var init = { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true }
  target.dispatchEvent(new window.KeyboardEvent('keydown', init))
  target.dispatchEvent(new window.KeyboardEvent('keyup', init))
  if (dialog) {
    // Give the page a moment to close it itself before pressing its close control.
    window.setTimeout(function () {
      if (openDialog() !== dialog) return
      var close = closeControl(dialog)
      if (close) close.click()
    }, 80)
  }
  return true
}
`
