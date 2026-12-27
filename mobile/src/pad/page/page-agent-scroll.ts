/** Page-side source: which area the triggers and jumps move, and how. */
export const PAGE_AGENT_SCROLL_SOURCE = String.raw`
// An inverted list is flipped by a transform, so its scroll offset runs against the screen.
function flip(el) {
  var t = styleOf(el).transform || ''
  var m = /matrix\(([^)]+)\)/.exec(t)
  return (m && parseFloat(m[1].split(',')[3]) < 0) || /scaleY\(-1\)|scale\(1,\s*-1\)/.test(t) ? -1 : 1
}

function scrolls(el) {
  var root = el === document.scrollingElement
  return (root || /(auto|scroll)/.test(styleOf(el).overflowY)) && el.scrollHeight > el.clientHeight + 1
}

// direction is visual: 1 reveals what is below, -1 what is above, 0 asks only for an area.
function canMove(el, direction) {
  if (!scrolls(el)) return false
  var d = direction * flip(el)
  if (d > 0) return el.scrollTop + el.clientHeight < el.scrollHeight - 1
  return d === 0 || el.scrollTop > 0
}

// The nearest area around the focus that can still move that way, else the largest one shown.
function scrollTarget(direction) {
  var from = current() || document.activeElement
  for (var n = from; n && n.nodeType === 1; n = n.parentElement) if (canMove(n, direction)) return n
  var scope = openDialog() || document
  var all = scope.querySelectorAll('*')
  var best = null, bestArea = 0
  for (var i = 0; i < all.length; i++) {
    if (!canMove(all[i], direction) || !shown(all[i])) continue
    var r = all[i].getBoundingClientRect()
    var area = Math.max(0, Math.min(r.right, window.innerWidth) - Math.max(r.left, 0)) *
      Math.max(0, Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0))
    if (area > bestArea) { best = all[i]; bestArea = area }
  }
  var page = document.scrollingElement
  return best || (!openDialog() && page && canMove(page, direction) ? page : null)
}

function terminal() {
  var all = document.querySelectorAll('.xterm')
  for (var i = 0; i < all.length; i++) {
    var r = all[i].getBoundingClientRect()
    if (r.width <= 1 || r.height <= 1 || !shown(all[i])) continue
    // The chat view of a terminal agent covers its live terminal.
    var top = document.elementFromPoint ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null
    if (!top || all[i].contains(top) || top.contains(all[i])) return all[i]
  }
  return null
}

// The field that mirrors keys to the shell, too small to see; without one, xterm's own.
function terminalField() {
  var all = document.querySelectorAll('input,textarea')
  for (var i = 0; i < all.length; i++) {
    var r = all[i].getBoundingClientRect()
    if (isTextField(all[i]) && !all[i].disabled && !all[i].closest('.xterm') && (r.width <= 4 || r.height <= 4) &&
        styleOf(all[i]).display !== 'none') return all[i]
  }
  return terminal().querySelector('textarea')
}

function textTarget() {
  if (inTerminal()) return terminalField()
  var el = cursor() || document.activeElement
  return isTextField(el) ? el : null
}

// A shown terminal has the pad unless a dialog, the pad's cursor or a text field took it.
function inTerminal() {
  var term = terminal()
  if (!term || openDialog() || cursor()) return false
  var active = document.activeElement
  if (!isTextField(active) || term.contains(active)) return true
  // The live terminal input is a field too small to see that mirrors keys to the shell.
  var r = active.getBoundingClientRect()
  return r.width <= 4 || r.height <= 4 || !shown(active)
}

// xterm draws its own scrollback, so it takes wheel events rather than a scroll offset.
function wheel(dy) {
  var term = terminal()
  if (!term) return
  var target = term.querySelector('.xterm-screen') || term
  target.dispatchEvent(new window.WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: dy, deltaMode: 0 }))
}

var loop = 0, speed = 0, fed = 0
function scrollStop() {
  if (loop) window.cancelAnimationFrame(loop)
  loop = 0
  speed = 0
  return true
}

// Called again while the trigger is held; unfed, it stops by itself, so a lost release cannot run on.
function scroll(pxPerSecond) {
  if (loop && speed * pxPerSecond > 0) {
    speed = pxPerSecond
    fed = Date.now()
    return true
  }
  scrollStop()
  if (!pxPerSecond) return true
  speed = pxPerSecond
  fed = Date.now()
  var direction = pxPerSecond > 0 ? 1 : -1
  var last = null, rest = 0, target = null
  var useWheel = inTerminal() || (!!terminal() && !openDialog() && !scrollTarget(direction))
  function frame(now) {
    if (Date.now() - fed > 600) return scrollStop()
    // Capped so a stalled frame does not leap.
    rest += speed * Math.min(0.05, last === null ? 1 / 60 : (now - last) / 1000)
    last = now
    var px = rest < 0 ? Math.ceil(rest) : Math.floor(rest)
    rest -= px
    if (px) {
      if (useWheel) wheel(px)
      else {
        if (!target || !target.isConnected || !canMove(target, direction)) target = scrollTarget(direction)
        if (target) target.scrollTop += px * flip(target)
      }
    }
    loop = window.requestAnimationFrame(frame)
  }
  loop = window.requestAnimationFrame(frame)
  return true
}

// The rows of a list: the first descendant chain that branches.
function rows(el) {
  var n = el
  while (n.children.length === 1) n = n.children[0]
  return Array.prototype.slice.call(n.children)
}

function jump(where) {
  if (inTerminal()) {
    wheel(where === 'prev' ? -window.innerHeight * 0.8 : where === 'next' ? window.innerHeight * 0.8 : 1e7)
    return true
  }
  var el = scrollTarget(0)
  if (!el) return false
  var sign = flip(el)
  if (where === 'end') {
    el.scrollTop = sign > 0 ? el.scrollHeight : 0
    return true
  }
  var top = el.getBoundingClientRect().top
  var offsets = rows(el)
    .map(function (row) { return row.getBoundingClientRect() })
    .filter(function (r) { return r.height > 1 })
    .map(function (r) { return r.top - top })
    .filter(function (o) { return where === 'next' ? o > 4 : o < -4 })
  var delta = offsets.length
    ? (where === 'next' ? Math.min.apply(null, offsets) : Math.max.apply(null, offsets))
    : (where === 'next' ? 0.8 : -0.8) * el.clientHeight
  el.scrollTop += delta * sign
  return true
}
`
