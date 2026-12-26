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

function press(el) {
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

function activate() {
  // The terminal has the pad: what a touch last focused is not what A points at.
  if (inTerminal()) return false
  var el = current()
  return el ? press(el) : false
}

// The next tab of the tab strip holding the focus, else of the first strip shown.
function tab(delta) {
  var strips = (openDialog() || document).querySelectorAll('[role="tablist"]')
  var focused = current()
  var best = null
  for (var i = 0; i < strips.length; i++) {
    var tabs = Array.prototype.filter.call(strips[i].querySelectorAll('[role="tab"]'), usable)
    if (tabs.length < 2) continue
    if (focused && strips[i].contains(focused)) { best = tabs; break }
    if (!best) best = tabs
  }
  if (!best) return false
  var at = 0
  for (var j = 0; j < best.length; j++) if (best[j].getAttribute('aria-selected') === 'true') at = j
  var next = best[(at + delta + best.length) % best.length]
  if (next.scrollIntoView) next.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  return press(next)
}

// Focuses the text field the soft keyboard would type into.
function focusText() {
  var el = textTarget()
  if (!el) return false
  if (el !== document.activeElement) el.focus({ preventScroll: true })
  return true
}

function dismissDialog() {
  return openDialog() ? dismiss() : false
}

// Gives the pad back to the terminal behind the cursor.
function release() {
  if (!terminal() || !cursor()) return false
  clearFocus()
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur()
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
