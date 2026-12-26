package expo.modules.pocketdeckpad

import android.app.Activity
import android.graphics.Rect
import android.os.SystemClock
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.widget.EditText

/**
 * D-pad and `A` for screens no JavaScript surface answers for: Android's own focus is moved and
 * pressed instead. A pad whose D-pad is a hat never produces the arrow keys Android navigates by
 * (the tap swallows its motion), so on such a screen nothing would move at all.
 */
object PadFocusFallback {
  /** What happened, in a word or two, for the pad debug line: `moved:Type` or why not. */
  fun move(activity: Activity, direction: String): String {
    val focusDirection = when (direction) {
      "up" -> View.FOCUS_UP
      "down" -> View.FOCUS_DOWN
      "left" -> View.FOCUS_LEFT
      "right" -> View.FOCUS_RIGHT
      else -> return "bad-direction"
    }
    val root = activity.window?.decorView ?: return "no-window"
    // A sheet is a window of its own above this one, and moves its own focus.
    if (!root.hasWindowFocus()) {
      return "sheet-has-focus"
    }
    val content = activity.findViewById<ViewGroup>(android.R.id.content) ?: return "no-content"
    val focused = root.findFocus()?.takeIf { NativeControls.isControl(it) }
    // The first press only shows where focus is, as a keyboard's first arrow does.
    if (focused == null || root.isInTouchMode || !NativeFocusRing.isRinged(focused)) {
      val start = focused ?: NativeControls.first(content) ?: return "nothing-focusable"
      if (!start.requestFocusFromTouch()) {
        return "refused:${start.javaClass.simpleName}"
      }
      NativeFocusRing.ringPadFocus(start)
      return "entered:${start.javaClass.simpleName}"
    }
    val next = NativeControls.towards(content, focused, focusDirection) ?: return "nothing-that-way"
    if (!next.requestFocus(focusDirection)) {
      return "refused:${next.javaClass.simpleName}"
    }
    NativeFocusRing.ringPadFocus(next)
    return "moved:${next.javaClass.simpleName}"
  }

  /** Presses the focused control the way a keyboard's centre key would. */
  fun activate(activity: Activity): String {
    val root = activity.window?.decorView ?: return "no-window"
    if (!root.hasWindowFocus()) {
      return "sheet-has-focus"
    }
    val focused = root.findFocus() ?: return "nothing-focused"
    if (focused is EditText) {
      return "text-field"
    }
    val now = SystemClock.uptimeMillis()
    val down = KeyEvent(now, now, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_DPAD_CENTER, 0)
    focused.dispatchKeyEvent(down)
    val pressed = focused.dispatchKeyEvent(KeyEvent.changeAction(down, KeyEvent.ACTION_UP))
    return "${if (pressed) "pressed" else "ignored"}:${focused.javaClass.simpleName}"
  }

  /**
   * L2/R2 on a screen nothing else scrolls: the nearest area around the focused control that can
   * still move that way, or with nothing focused the largest such area on screen.
   */
  fun scroll(activity: Activity, deltaDp: Double): String {
    val root = activity.window?.decorView ?: return "no-window"
    if (!root.hasWindowFocus()) {
      return "sheet-has-focus"
    }
    if (deltaDp == 0.0) {
      return "zero"
    }
    val direction = if (deltaDp > 0) 1 else -1
    val target = scrollableAround(root.findFocus(), direction)
      ?: activity.findViewById<View>(android.R.id.content)?.let { largestScrollable(it, direction) }
      ?: return "no-scrollable"
    val before = target.scrollY
    target.scrollBy(0, (deltaDp * target.resources.displayMetrics.density).toInt())
    return "${target.javaClass.simpleName}:${before}->${target.scrollY}"
  }

  private fun scrollableAround(view: View?, direction: Int): View? {
    var current: View? = view
    while (current != null) {
      if (current.isShown && current.canScrollVertically(direction)) {
        return current
      }
      current = current.parent as? View
    }
    return null
  }

  private fun largestScrollable(container: View, direction: Int): View? {
    var best: View? = null
    var bestArea = 0
    val visible = Rect()
    fun visit(view: View) {
      if (!view.isShown) {
        return
      }
      if (view.canScrollVertically(direction) && view.getGlobalVisibleRect(visible)) {
        val area = visible.width() * visible.height()
        if (area > bestArea) {
          best = view
          bestArea = area
        }
      }
      if (view is ViewGroup) {
        for (index in 0 until view.childCount) {
          visit(view.getChildAt(index))
        }
      }
    }
    visit(container)
    return best
  }
}
