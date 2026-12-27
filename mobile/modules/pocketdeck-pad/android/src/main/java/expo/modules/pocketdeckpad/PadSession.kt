package expo.modules.pocketdeckpad

import android.app.Activity
import android.graphics.Rect
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.view.InputDevice
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.Window
import org.json.JSONException
import org.json.JSONObject

/** What the session tells JavaScript. */
internal interface PadListener {
  fun intent(intent: JSONObject)
  fun devices(devices: List<InputDevice>)
  fun wheel(open: Boolean)
}

/**
 * One core and the window it reads: events in, the dial, haptics, ticks and intents out. It holds no
 * behaviour. Main thread only.
 */
internal class PadSession(private val listener: PadListener) {
  private val handler = Handler(Looper.getMainLooper())
  private val input = Input()
  private val handle = PadCore.create()
  private val axesByDevice = mutableMapOf<Int, DeviceAxes>()
  private var activity: Activity? = null
  private var tap: PadWindowTap? = null
  private var overlay: PadOverlayView? = null
  private var content: ViewGroup? = null
  private var reduceMotion = false
  private var theme: DialTheme? = null
  private var wheelOpen = false
  private var pumping = false
  private var engagedAt = 0L

  var padAttached = false
    private set

  private val tick = Runnable { request(timed("tick", SystemClock.uptimeMillis())) }

  /**
   * The stick pump (DIAL-36). The click wheel is polled, not evented: the core wants to know where
   * the stick *is* once per display frame. It stops itself shortly after both sticks return to rest,
   * so an idle app posts nothing; the core must see them rest before a closed wheel can reopen.
   */
  private val pumpSticks = object : Runnable {
    override fun run() {
      pumping = false
      val now = SystemClock.uptimeMillis()
      if (input.sticksEngaged()) engagedAt = now
      send(input.sticks(now))
      if (now - engagedAt < REST_MS) pump()
    }
  }

  private val onLayout = View.OnLayoutChangeListener { view, l, t, r, b, ol, ot, or, ob ->
    if (r - l != or - ol || b - t != ob - ot) {
      sendViewport(view)
      excludeEdges()
    }
  }

  /** Follows the current activity; safe to call again for the same one. */
  fun attach(next: Activity) {
    val window = next.window ?: return
    val root = next.findViewById<ViewGroup>(android.R.id.content) ?: return
    if (activity !== next) {
      detach()
      activity = next
      content = root
      overlay = PadOverlayView(next) { action, side, steps -> touch(action, side, steps) }
      theme?.let { overlay?.setTheme(it) }
      root.addOnLayoutChangeListener(onLayout)
    }
    overlay?.let { if (it.parent !== root) root.addView(it, ViewGroup.LayoutParams(MATCH, MATCH)) }
    if (tap == null) {
      val delegate = window.callback ?: return
      tap = PadWindowTap(delegate, this).also { window.callback = it }
    }
    sendViewport(root)
    refreshDevices()
  }

  fun detach() {
    reset()
    val window: Window? = activity?.window
    val installed = tap
    // Only restore when nothing else wrapped us since; a wrapper left in place passes through.
    if (window != null && installed != null && window.callback === installed) {
      window.callback = installed.delegate
    }
    installed?.retired = true
    tap = null
    content?.removeOnLayoutChangeListener(onLayout)
    overlay?.let { (it.parent as? ViewGroup)?.removeView(it) }
    padAttached = false
    excludeEdges()
    overlay = null
    content = null
    activity = null
  }

  fun destroy() {
    detach()
    handler.removeCallbacksAndMessages(null)
    PadCore.destroy(handle)
  }

  fun refreshDevices() {
    val devices = InputDevice.getDeviceIds().toList()
      .mapNotNull { InputDevice.getDevice(it) }
      .filter { isGameController(it) }
    val lost = axesByDevice.keys.any { id -> devices.none { it.id == id } }
    axesByDevice.clear()
    devices.forEach { axesByDevice[it.id] = deviceAxesOf(it) }
    // A release for a button held as the pad vanished never comes.
    if (lost) reset()
    padAttached = devices.isNotEmpty()
    excludeEdges()
    listener.devices(devices)
  }

  /** Neutral, wheel closed. */
  fun reset() {
    content?.removeCallbacks(pumpSticks)
    pumping = false
    input.clear()
    request(JSONObject().put("type", "reset"))
  }

  fun setTheme(next: DialTheme) {
    theme = next
    overlay?.setTheme(next)
  }

  fun setContext(context: JSONObject) {
    reduceMotion = context.optBoolean("reduceMotion")
    request(JSONObject().put("type", "context").put("context", context))
  }

  fun arrange(arrangements: JSONObject) {
    request(JSONObject().put("type", "arrange").put("arrangements", arrangements))
  }

  fun summon(wheel: JSONObject?) {
    request(JSONObject().put("type", "summon").put("wheel", wheel ?: JSONObject.NULL))
  }

  fun onKey(event: KeyEvent) = send(input.key(event, axesOf(event.deviceId)))

  fun onMotion(event: MotionEvent) {
    send(input.motion(event, axesOf(event.deviceId)))
    if (input.sticksEngaged()) {
      engagedAt = SystemClock.uptimeMillis()
      pump()
    }
  }

  /** True when the pad layer took the touch. */
  fun onTouch(event: MotionEvent): Boolean {
    val view = overlay ?: return false
    val root = content ?: return false
    val origin = IntArray(2)
    root.getLocationInWindow(origin)
    return view.handleTouch(event, origin, root.width.toFloat())
  }

  private fun axesOf(deviceId: Int): DeviceAxes {
    axesByDevice[deviceId]?.let { return it }
    val device = InputDevice.getDevice(deviceId)
    val resolved = deviceAxesOf(device)
    // An unknown device is not cached, so it is resolved properly once Android knows it.
    if (device != null) axesByDevice[deviceId] = resolved
    return resolved
  }

  private fun touch(action: String, side: String, steps: Int) {
    val request = timed("touch", SystemClock.uptimeMillis()).put("action", action).put("side", side)
    if (steps != 0) request.put("steps", steps)
    request(request)
  }

  private fun pump() {
    val view = content ?: return
    if (pumping) return
    pumping = true
    view.postOnAnimation(pumpSticks)
  }

  private fun send(events: List<Input.Raw>) {
    for (raw in events) request(timed("input", raw.t).put("event", raw.event))
  }

  private fun timed(type: String, t: Long) = JSONObject().put("type", type).put("t", t)

  private fun sendViewport(view: View) {
    if (view.width == 0 || view.height == 0) return
    val density = view.resources.displayMetrics.density
    request(
      JSONObject().put("type", "viewport")
        .put("width", (view.width / density).toDouble())
        .put("height", (view.height / density).toDouble())
    )
  }

  /**
   * With gesture navigation a swipe in from a side edge is the system's Back. The wheels' edge swipe
   * (DIAL-13) reserves a band on each side, centred on the wheels' height; Android grants at most
   * 200 dp per edge.
   */
  private fun excludeEdges() {
    val view = content ?: return
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return
    if (!padAttached) {
      view.systemGestureExclusionRects = emptyList()
      return
    }
    val density = view.resources.displayMetrics.density
    val band = Math.round(200 * density)
    val edge = Math.round(PadOverlayView.EDGE * density)
    val top = view.height / 2 - band / 2
    view.systemGestureExclusionRects = listOf(
      Rect(0, top, edge, top + band),
      Rect(view.width - edge, top, view.width, top + band)
    )
  }

  /** One request; plays its haptics, schedules the next tick, redraws when asked. */
  private fun request(json: JSONObject) {
    val reply = try {
      JSONObject(PadCore.request(handle, json.toString()))
    } catch (error: JSONException) {
      Log.w(TAG, "unreadable core reply: ${error.message}")
      return
    }
    if (reply.has("error")) Log.w(TAG, "core: ${reply.optString("error")}")
    val open = reply.optBoolean("wheelOpen")
    overlay?.let { view ->
      val dial = if (padAttached) reply.optJSONObject("dial") else null
      if (reply.optBoolean("redraw") || view.isOpen != (dial != null)) view.show(dial, reduceMotion)
    }
    activity?.let { context ->
      reply.optJSONArray("effects")?.let { effects ->
        for (i in 0 until effects.length()) playPadHaptic(context, effects.optString(i))
      }
    }
    handler.removeCallbacks(tick)
    if (!reply.isNull("nextDeadline")) {
      // Never sooner than the next half frame: a deadline already past must not spin the loop.
      val at = maxOf(reply.optLong("nextDeadline"), SystemClock.uptimeMillis() + 8)
      handler.postAtTime(tick, at)
    }
    if (open != wheelOpen) {
      wheelOpen = open
      listener.wheel(open)
    }
    reply.optJSONArray("intents")?.let { intents ->
      for (i in 0 until intents.length()) intents.optJSONObject(i)?.let(listener::intent)
    }
  }

  private companion object {
    const val TAG = "PocketdeckPad"
    // Longer than the core's `wheel_rearm_ms`.
    const val REST_MS = 400L
    const val MATCH = ViewGroup.LayoutParams.MATCH_PARENT
  }
}
