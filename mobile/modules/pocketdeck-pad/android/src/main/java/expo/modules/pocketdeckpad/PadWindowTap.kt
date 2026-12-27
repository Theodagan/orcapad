package expo.modules.pocketdeckpad

import android.view.KeyEvent
import android.view.MotionEvent
import android.view.Window

/**
 * Wraps `Window.Callback`, the earliest point the app can observe an event, even one a focused
 * WebView would consume. Pad keys and sticks stop here, so Android's fallback keys and WebView focus
 * traversal cannot double an action. A sheet or dialog is a window of its own and never passes here.
 */
internal class PadWindowTap(
  val delegate: Window.Callback,
  private val session: PadSession
) : Window.Callback by delegate {
  /** Set when the session let go but something wrapped us since; it then only passes through. */
  var retired = false

  private val active: Boolean get() = !retired && session.padAttached

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    delegate.onWindowFocusChanged(hasFocus)
    // Releases go to the window that took focus, so nothing may stay held.
    if (!hasFocus && active) session.reset()
  }

  override fun dispatchKeyEvent(event: KeyEvent): Boolean {
    if (active && isControllerEvent(event) && Input.isPadKey(event)) {
      session.onKey(event)
      return true
    }
    return delegate.dispatchKeyEvent(event)
  }

  override fun dispatchGenericMotionEvent(event: MotionEvent): Boolean {
    if (active && event.isFromSource(android.view.InputDevice.SOURCE_JOYSTICK)) {
      session.onMotion(event)
      return true
    }
    return delegate.dispatchGenericMotionEvent(event)
  }

  private var cancelled = false

  override fun dispatchTouchEvent(event: MotionEvent): Boolean {
    if (event.actionMasked == MotionEvent.ACTION_DOWN) cancelled = false
    if (!active && !cancelled) return delegate.dispatchTouchEvent(event)
    val taken = session.onTouch(event)
    if (!taken && !cancelled) return delegate.dispatchTouchEvent(event)
    // The app saw this gesture begin: tell it once that it is over, then keep the rest.
    if (!cancelled) {
      cancelled = true
      if (event.actionMasked != MotionEvent.ACTION_DOWN) {
        val cancel = MotionEvent.obtain(event).apply { action = MotionEvent.ACTION_CANCEL }
        delegate.dispatchTouchEvent(cancel)
        cancel.recycle()
      }
    }
    return true
  }
}
