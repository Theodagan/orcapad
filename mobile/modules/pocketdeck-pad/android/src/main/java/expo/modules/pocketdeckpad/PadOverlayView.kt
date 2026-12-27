package expo.modules.pocketdeckpad

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.view.MotionEvent
import android.view.View
import org.json.JSONObject
import kotlin.math.abs

/**
 * The open wheel above React content, and the touches that drive it (TOUCH-1, DIAL-13; lifted from
 * Pocketdeck's FrameView). It is GONE while no dial is open, so [handleTouch] is fed by the window
 * tap rather than by the view tree. Coordinates are dp.
 */
@SuppressLint("ViewConstructor")
internal class PadOverlayView(
  context: Context,
  /** A wheel gesture: `open`, `turn` (with steps), `validate`, `dismiss`. */
  private val wheel: (action: String, side: String, steps: Int) -> Unit
) : View(context) {
  private enum class Drag { NONE, EDGE, RING }

  private val density = context.resources.displayMetrics.density
  private val dial = Dial()
  private var drag = Drag.NONE
  /** Whether the current gesture is the pad layer's; the app has then been told it is over. */
  private var claimed = false
  /** A swipe that opened the wheel never also taps in it. */
  private var openedByThisGesture = false
  private var downX = 0f
  private var downY = 0f
  private var lastY = 0f
  private var ringAcc = 0f

  init {
    visibility = GONE
    isFocusable = false
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
  }

  val isOpen: Boolean get() = dial.open()

  fun setTheme(theme: DialTheme) {
    dial.theme(theme)
    invalidate()
  }

  fun show(next: JSONObject?, reduceMotion: Boolean) {
    dial.update(next, reduceMotion)
    visibility = if (dial.open()) VISIBLE else GONE
    invalidate()
  }

  override fun onDraw(canvas: Canvas) {
    canvas.save()
    canvas.scale(density, density)
    dial.draw(canvas, width / density, height / density)
    canvas.restore()
    if (dial.animating()) postInvalidateOnAnimation()
  }

  /** True when the event belongs to the pad layer and must not reach the app. */
  fun handleTouch(event: MotionEvent, origin: IntArray, width: Float): Boolean {
    val x = (event.x - origin[0]) / density
    val y = (event.y - origin[1]) / density
    val w = width / density
    when (event.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        downX = x
        downY = y
        lastY = y
        ringAcc = 0f
        openedByThisGesture = false
        claimed = dial.open()
        drag = when {
          claimed -> Drag.RING
          x <= EDGE || x >= w - EDGE -> Drag.EDGE
          else -> Drag.NONE
        }
      }
      MotionEvent.ACTION_MOVE -> move(x, y, w)
      MotionEvent.ACTION_UP -> {
        val moved = abs(x - downX) > SLOP || abs(y - downY) > SLOP
        val was = claimed
        drag = Drag.NONE
        claimed = false
        if (was && !moved && !openedByThisGesture && dial.open()) tap(x, y)
        return was
      }
      MotionEvent.ACTION_CANCEL -> {
        val was = claimed
        drag = Drag.NONE
        claimed = false
        return was
      }
    }
    return claimed
  }

  private fun move(x: Float, y: Float, w: Float) {
    val dx = x - downX
    val dy = y - downY
    if (drag == Drag.EDGE) {
      val side = if (downX < w / 2) "left" else "right"
      val inward = if (side == "left") dx else -dx
      // An edge swipe opens that side's wheel; the same drag then turns it (DIAL-13).
      if (inward > SWIPE_IN && abs(dx) > abs(dy)) {
        claimed = true
        openedByThisGesture = true
        drag = Drag.RING
        lastY = y
        downX = x
        wheel("open", side, 0)
      } else if (abs(dy) > SLOP && abs(dy) > abs(dx)) {
        drag = Drag.NONE
      }
    }
    if (drag == Drag.RING && dial.open()) {
      val side = dial.side() ?: return
      val back = if (side == "left") -(x - downX) else x - downX
      if (back > DISMISS_BACK && abs(x - downX) > 1.5f * abs(dy)) {
        // Swiping back toward the edge puts the wheel away.
        drag = Drag.NONE
        wheel("dismiss", side, 0)
        return
      }
      // Dragging along the ring turns it, one entry per 30 px: up brings the next entry in.
      ringAcc += lastY - y
      var steps = 0
      while (ringAcc >= RING_STEP) {
        steps++
        ringAcc -= RING_STEP
      }
      while (ringAcc <= -RING_STEP) {
        steps--
        ringAcc += RING_STEP
      }
      if (steps != 0) wheel("turn", side, steps)
    }
    lastY = y
  }

  private fun tap(x: Float, y: Float) {
    val side = dial.side() ?: return
    val hit = dial.hit(x, y)
    when {
      hit == null -> wheel("dismiss", side, 0)
      hit == "validate" || hit == "dismiss" -> wheel(hit, side, 0)
      hit.startsWith("slot:") -> {
        val steps = hit.substring(5).toInt()
        if (steps != 0) wheel("turn", side, steps) else wheel("validate", side, 0)
      }
    }
  }

  companion object {
    /** Where an edge swipe starts (dp from the screen edge), how far it must come in, a step along the ring. */
    const val EDGE = 24f
    private const val SWIPE_IN = 40f
    private const val RING_STEP = 30f
    private const val SLOP = 8f
    private const val DISMISS_BACK = 60f
  }
}
