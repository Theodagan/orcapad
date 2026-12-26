/**
 * Page-side source: what can be focused and where an arrow goes. The selection rules are ported from
 * Pocketdeck's `code/core/app/src/navigation/spatial.rs` (NAV-3, NAV-10) onto DOM geometry.
 */
export const PAGE_AGENT_FOCUS_SOURCE = String.raw`
var MARK = 'data-orcapad-focus'
var ROLES = ['button','link','tab','menuitem','menuitemcheckbox','menuitemradio','option','checkbox','radio','switch','combobox','textbox','treeitem','slider']
var SELECTOR = 'a[href],button,input,select,textarea,summary,[tabindex],[contenteditable=""],[contenteditable="true"],' +
  ROLES.map(function (r) { return '[role="' + r + '"]' }).join(',')

function styleOf(el) { return window.getComputedStyle(el) }

function shown(el) {
  for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
    var s = styleOf(n)
    if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') return false
    if (n.hasAttribute('inert') || n.getAttribute('aria-hidden') === 'true') return false
  }
  return true
}

function usable(el) {
  if (el.disabled || el.getAttribute('aria-disabled') === 'true' || el.type === 'hidden') return false
  if (el.getAttribute('tabindex') === '-1' && ROLES.indexOf(el.getAttribute('role')) < 0 &&
      !el.matches('a[href],button,input,select,textarea')) return false
  var r = el.getBoundingClientRect()
  return r.width > 1 && r.height > 1 && shown(el)
}

// Whether the centre is inside the viewport and every clipping ancestor, and nothing covers it.
function placeOf(el) {
  var r = el.getBoundingClientRect()
  var x = r.left + r.width / 2, y = r.top + r.height / 2
  var visible = x >= 0 && y >= 0 && x <= window.innerWidth && y <= window.innerHeight
  var reachable = false
  for (var n = el.parentElement; n; n = n.parentElement) {
    var s = styleOf(n)
    if (/(auto|scroll)/.test(s.overflowY) && n.scrollHeight > n.clientHeight + 1) reachable = true
    if (s.overflowX === 'visible' && s.overflowY === 'visible') continue
    if (n === document.body || n === document.documentElement) continue
    var c = n.getBoundingClientRect()
    if (x < c.left || x > c.right || y < c.top || y > c.bottom) visible = false
  }
  if (document.documentElement.scrollHeight > window.innerHeight + 1) reachable = true
  if (visible && document.elementFromPoint) {
    var top = document.elementFromPoint(x, y)
    if (top && !el.contains(top) && !top.contains(el)) return { visible: false, reachable: false }
  }
  return { visible: visible, reachable: reachable }
}

function openDialog() {
  var all = document.querySelectorAll('dialog[open],[role="dialog"],[role="alertdialog"],[aria-modal="true"]')
  for (var i = all.length - 1; i >= 0; i--) {
    var r = all[i].getBoundingClientRect()
    if (r.width > 1 && r.height > 1 && shown(all[i])) return all[i]
  }
  return null
}

// Focus stays in an open dialog: it is the whole search scope.
function controls() {
  var scope = openDialog() || document
  var out = []
  var found = scope.querySelectorAll(SELECTOR)
  for (var i = 0; i < found.length; i++) {
    if (!usable(found[i])) continue
    var place = placeOf(found[i])
    if (place.visible || place.reachable) {
      out.push({ el: found[i], rect: found[i].getBoundingClientRect(), visible: place.visible })
    }
  }
  return out
}

function currentIn(list) {
  var marked = document.querySelector('[' + MARK + ']')
  var order = [marked, document.activeElement]
  for (var i = 0; i < order.length; i++) {
    for (var j = 0; j < list.length; j++) if (list[j].el === order[i]) return list[j]
  }
  return null
}

function centre(r) { return { x: r.left + r.width / 2, y: r.top + r.height / 2 } }

function ahead(from, to, dir) {
  var f = centre(from), t = centre(to)
  if (dir === 'up') return t.y < f.y - 1
  if (dir === 'down') return t.y > f.y + 1
  if (dir === 'left') return t.x < f.x - 1
  return t.x > f.x + 1
}

function crossGap(a, b, dir) {
  return dir === 'up' || dir === 'down'
    ? Math.max(0, b.left - a.right, a.left - b.right)
    : Math.max(0, b.top - a.bottom, a.top - b.bottom)
}

function score(from, to, dir) {
  var f = centre(from), t = centre(to)
  var along = dir === 'up' || dir === 'down' ? Math.abs(t.y - f.y) : Math.abs(t.x - f.x)
  return along + 2 * crossGap(from, to, dir)
}

// Controls in line with the focused one win; among them, the nearest.
function nearest(from, list, dir) {
  var inLine = list.filter(function (c) { return crossGap(from, c.rect, dir) === 0 })
  var pool = inLine.length ? inLine : list
  var best = null
  for (var i = 0; i < pool.length; i++) {
    if (!best || score(from, pool[i].rect, dir) < score(from, best.rect, dir)) best = pool[i]
  }
  return best
}

function containerOf(list, el) {
  for (var n = el.parentElement; n; n = n.parentElement) {
    for (var i = 0; i < list.length; i++) if (list[i].el === n) return n
  }
  return null
}

function step(list, origin, dir) {
  var sideways = dir === 'left' || dir === 'right'
  var candidates = list.filter(function (c) {
    return c !== origin && !c.el.contains(origin.el) && (!sideways || c.visible) &&
      !(dir === 'up' && origin.el.contains(c.el)) && ahead(origin.rect, c.rect, dir)
  })
  // Down from a container enters it at its topmost control.
  if (dir === 'down') {
    var children = list.filter(function (c) { return c !== origin && containerOf(list, c.el) === origin.el })
    children.sort(function (a, b) { return a.rect.top - b.rect.top || a.rect.left - b.rect.left })
    if (children.length) return children[0]
  }
  var parent = containerOf(list, origin.el)
  if (parent) {
    var inside = nearest(origin.rect, candidates.filter(function (c) { return c.el !== parent && parent.contains(c.el) }), dir)
    if (inside) return inside
  }
  return nearest(origin.rect, candidates, dir)
}

function isTextField(el) {
  if (!el) return false
  if (el.isContentEditable || el.getAttribute('contenteditable') === 'true' || el.tagName === 'TEXTAREA') return true
  if (el.tagName === 'INPUT') return !/^(button|submit|reset|checkbox|radio|range|color|file|image|hidden)$/.test(el.type)
  return el.getAttribute('role') === 'textbox'
}

// Android gives the shown page native focus, which would ring a control nobody chose. Tab brings the page's rings back.
function installStyle() {
  if (!document.getElementById('orcapad-focus-style')) {
    var style = document.createElement('style')
    style.id = 'orcapad-focus-style'
    style.textContent = '[' + MARK + ']{outline:3px solid #3b82f6 !important;outline-offset:-3px !important}' +
      'html.orcapad :focus-visible:not([' + MARK + ']){outline:none !important}'
    document.head.appendChild(style)
    document.addEventListener('keydown', function (e) {
      if (e.isTrusted && e.key === 'Tab') document.documentElement.classList.remove('orcapad')
    }, true)
  }
  document.documentElement.classList.add('orcapad')
}

function clearFocus() {
  var old = document.querySelectorAll('[' + MARK + ']')
  for (var i = 0; i < old.length; i++) old[i].removeAttribute(MARK)
}

function drawFocus(el) {
  installStyle()
  clearFocus()
  el.setAttribute(MARK, '')
}

function focusControl(el) {
  drawFocus(el)
  // A text field is only marked: focusing it is what activating it does.
  if (isTextField(el)) {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur()
  } else if (el.focus) {
    el.focus({ preventScroll: true })
  }
  if (el.scrollIntoView) el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

function move(dir) {
  var list = controls()
  var origin = currentIn(list)
  var next
  if (origin) {
    next = step(list, origin, dir)
    if (!next) {
      drawFocus(origin.el)
      return false
    }
  } else {
    var seen = list.filter(function (c) { return c.visible })
    seen.sort(function (a, b) { return a.rect.top - b.rect.top || a.rect.left - b.rect.left })
    next = seen[0]
  }
  if (!next) return false
  focusControl(next.el)
  return true
}

function pointable(el) {
  if (!el || !el.matches(SELECTOR) || !(openDialog() || document).contains(el) || !usable(el)) return null
  var place = placeOf(el)
  return place.visible || place.reachable ? el : null
}

function cursor() { return pointable(document.querySelector('[' + MARK + ']')) }

// Checks only the two candidates: this runs on every command and state read.
function current() { return cursor() || pointable(document.activeElement) }
`
