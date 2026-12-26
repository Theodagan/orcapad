package expo.modules.pocketdeckpad

import android.graphics.Rect
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import android.widget.EditText
import kotlin.math.abs
import kotlin.math.max

/**
 * What the D-pad can stand on in a native screen, and which one an arrow reaches. The rules are the
 * page script's (page-agent-focus.ts); Android's own search also stops on scroll views.
 */
internal object NativeControls {
  fun isControl(view: View): Boolean =
    view.isShown && view.isEnabled && (view.isClickable || view is EditText || view is WebView) &&
      isOpaqueEnough(view)

  // Orca keeps hidden buttons mounted under a transparent parent.
  private fun isOpaqueEnough(view: View): Boolean =
    generateSequence(view) { it.parent as? View }.all { it.alpha > 0.05f }

  /** The topmost control on screen, leftmost first; with none on screen, the first a list can bring in. */
  fun first(container: ViewGroup): View? {
    val all = controls(container)
    return all.filter { onScreen(it) }.ifEmpty { all.filter { scrollerOf(it) != null } }
      .minWithOrNull(compareBy({ boundsOf(it).top }, { boundsOf(it).left }))
  }

  fun towards(container: ViewGroup, from: View, direction: Int): View? {
    val origin = boundsOf(from)
    val vertical = direction == View.FOCUS_UP || direction == View.FOCUS_DOWN
    val scroller = scrollerOf(from)
    val ahead = controls(container).filter {
      // Off screen, only what the same list can bring in.
      it !== from && isAhead(origin, boundsOf(it), direction) &&
        (onScreen(it) || (vertical && scroller != null && scrollerOf(it) === scroller))
    }
    val inLine = ahead.filter { gap(origin, boundsOf(it), vertical) == 0 }
    return inLine.ifEmpty { ahead }.minByOrNull {
      val bounds = boundsOf(it)
      val along = if (vertical) bounds.centerY() - origin.centerY() else bounds.centerX() - origin.centerX()
      abs(along) + 2 * gap(origin, bounds, vertical)
    }
  }

  private fun controls(container: ViewGroup): List<View> {
    val focusables = ArrayList<View>()
    container.addFocusables(focusables, View.FOCUS_DOWN, View.FOCUSABLES_ALL)
    return focusables.filter { it !== container && isControl(it) }
  }

  private fun boundsOf(view: View): Rect {
    val at = IntArray(2)
    view.getLocationInWindow(at)
    return Rect(at[0], at[1], at[0] + view.width, at[1] + view.height)
  }

  private fun onScreen(view: View): Boolean = view.getGlobalVisibleRect(Rect())

  private fun scrollerOf(view: View): View? {
    var parent = view.parent as? View
    while (parent != null) {
      if (parent.canScrollVertically(1) || parent.canScrollVertically(-1)) return parent
      parent = parent.parent as? View
    }
    return null
  }

  private fun isAhead(from: Rect, to: Rect, direction: Int): Boolean = when (direction) {
    View.FOCUS_UP -> to.centerY() < from.centerY() - 1
    View.FOCUS_DOWN -> to.centerY() > from.centerY() + 1
    View.FOCUS_LEFT -> to.centerX() < from.centerX() - 1
    else -> to.centerX() > from.centerX() + 1
  }

  private fun gap(a: Rect, b: Rect, vertical: Boolean): Int =
    if (vertical) max(0, max(b.left - a.right, a.left - b.right))
    else max(0, max(b.top - a.bottom, a.top - b.bottom))
}
