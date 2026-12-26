package expo.modules.pocketdeckpad

import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.view.View
import android.view.ViewTreeObserver
import java.lang.ref.WeakReference
import java.util.WeakHashMap

/**
 * A visible focus ring for the view the pad focused on a screen the page script does not answer for.
 *
 * It is a foreground drawable, put on the view that takes focus and handed back when focus leaves,
 * so whatever the view already drew over itself (a ripple) comes back untouched.
 */
object NativeFocusRing {
  private const val ACCENT = 0xFF3B82F6.toInt()
  private const val TINT = 0x2E3B82F6
  private const val STROKE_DP = 3
  private const val RADIUS_DP = 8

  private val displaced = WeakHashMap<View, Drawable?>()
  private val detachWatchers = WeakHashMap<View, View.OnAttachStateChangeListener>()
  /** Windows where only the pad's own fallback focus is ringed, not every focus change. */
  private val padRoots = WeakHashMap<View, ViewTreeObserver.OnGlobalFocusChangeListener>()
  private var padFocused: WeakReference<View>? = null

  /**
   * Rings one view the pad focused in the app window, where JavaScript draws every other cursor.
   * The ring leaves as soon as anything else takes focus.
   */
  fun ringPadFocus(view: View) {
    val root = view.rootView ?: return
    if (!padRoots.containsKey(root)) {
      val listener = ViewTreeObserver.OnGlobalFocusChangeListener { _, gained ->
        val current = padFocused?.get()
        if (current != null && current !== gained) {
          release(current)
          padFocused = null
        }
      }
      root.viewTreeObserver.addOnGlobalFocusChangeListener(listener)
      padRoots[root] = listener
    }
    padFocused?.get()?.let { if (it !== view) release(it) }
    ring(view)
    padFocused = WeakReference(view)
  }

  /**
   * The first focusable view inside `container` that has no focusable view inside it. A scroll
   * view or a card is focusable too, but focus on one of those has nowhere to go from there.
   */
  fun firstControlWithin(container: View): View? {
    val focusables = ArrayList<View>()
    container.addFocusables(focusables, View.FOCUS_DOWN, View.FOCUSABLES_ALL)
    return focusables.firstOrNull { candidate ->
      candidate !== container && focusables.none { other -> other !== candidate && isInside(other, candidate) }
    }
  }

  private fun isInside(view: View, ancestor: View): Boolean {
    var parent = view.parent
    while (parent != null) {
      if (parent === ancestor) {
        return true
      }
      parent = parent.parent
    }
    return false
  }

  private fun ring(view: View) {
    if (!displaced.containsKey(view)) {
      displaced[view] = view.foreground
    }
    // React Native recycles the native views of what it unmounts. A view that leaves the window
    // still ringed would come back as some other element carrying the ring, so the ring goes with it.
    if (!detachWatchers.containsKey(view)) {
      val watcher = object : View.OnAttachStateChangeListener {
        override fun onViewAttachedToWindow(attached: View) {}

        override fun onViewDetachedFromWindow(detached: View) {
          release(detached)
          detached.removeOnAttachStateChangeListener(this)
          detachWatchers.remove(detached)
        }
      }
      view.addOnAttachStateChangeListener(watcher)
      detachWatchers[view] = watcher
    }
    val density = view.resources.displayMetrics.density
    view.foreground = GradientDrawable().apply {
      setColor(TINT)
      setStroke((STROKE_DP * density).toInt(), ACCENT)
      cornerRadius = RADIUS_DP * density
    }
  }

  private fun release(view: View) {
    if (displaced.containsKey(view)) {
      view.foreground = displaced.remove(view)
    }
  }
}
