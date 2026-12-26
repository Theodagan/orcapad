package expo.modules.pocketdeckpad

import android.app.Activity
import android.graphics.Rect
import android.net.Uri
import android.os.Build
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView

/** The nativeID React puts on the view that holds the right panel's page. */
private const val DOCKED_NATIVE_ID = "pad-docked-page"

/**
 * The private origin only Orca's mobile web shell serves (MobileWebShellOrigin.kt). Matched rather
 * than the view class, which a minifier may rename; terminals and previews never load it.
 */
private const val SHELL_HOST_SUFFIX = ".orca-mobile-web.invalid"

/**
 * The shown Orca page for `target`: the largest visible shell WebView inside the docked view, or the
 * largest outside it. A parked spare sits under an `alpha = 0` parent, so the walk never enters it.
 */
internal fun findShellPage(activity: Activity, target: String): WebView? {
  val wantDocked = target == "docked"
  val visible = Rect()
  var best: WebView? = null
  var bestArea = 0
  fun visit(view: View, inDocked: Boolean) {
    if (view.visibility != View.VISIBLE || view.alpha == 0f) return
    val docked = inDocked ||
      view.getTag(com.facebook.react.R.id.view_tag_native_id) == DOCKED_NATIVE_ID
    if (view is WebView) {
      if (docked != wantDocked || !isShellPage(view) || !view.getGlobalVisibleRect(visible)) return
      val area = visible.width() * visible.height()
      // Equal areas: the later sibling is drawn on top.
      if (area > 0 && area >= bestArea) {
        best = view
        bestArea = area
      }
    } else if (view is ViewGroup) {
      for (index in 0 until view.childCount) visit(view.getChildAt(index), docked)
    }
  }
  visit(activity.window?.decorView ?: return null, false)
  // The page draws its own focus; Android would tint the whole of it.
  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) best?.defaultFocusHighlightEnabled = false
  return best
}

private fun isShellPage(view: WebView): Boolean =
  view.url?.let { Uri.parse(it).host?.endsWith(SHELL_HOST_SUFFIX) } == true
