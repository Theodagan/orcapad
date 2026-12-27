package expo.modules.pocketdeckpad

import android.content.Context
import android.hardware.input.InputManager
import android.os.Handler
import android.os.Looper
import android.view.InputDevice
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONArray
import org.json.JSONObject

/** The pad layer's door from JavaScript. Everything that touches the session runs on the main thread. */
class PocketdeckPadModule : Module(), PadListener {
  private val main = Handler(Looper.getMainLooper())
  private var session: PadSession? = null
  // Kept here so a session created later starts with it.
  private var theme: DialTheme? = null
  private var arrangements: JSONObject? = null
  private var deviceListener: InputManager.InputDeviceListener? = null

  override fun definition() = ModuleDefinition {
    Name("PocketdeckPad")
    Events(EVENT_INTENT, EVENT_DEVICES, EVENT_WHEEL)

    Function("isAvailable") { PadCore.available }

    Function("start") {
      main.post { startSession() }
      PadCore.available
    }

    Function("stop") {
      main.post { stopSession() }
      Unit
    }

    Function("setTheme") { json: String ->
      main.post {
        DialTheme.parse(json)?.let { next ->
          theme = next
          session?.setTheme(next)
        }
      }
      Unit
    }

    // Objects cross as JSON so the core receives exactly what TypeScript wrote, nulls included.
    Function("setContext") { context: String ->
      main.post { session?.setContext(JSONObject(context)) }
      Unit
    }

    Function("arrange") { json: String ->
      main.post {
        val next = JSONObject(json)
        arrangements = next
        session?.arrange(next)
      }
      Unit
    }

    Function("summon") { wheel: String? ->
      main.post { session?.summon(wheel?.let { JSONObject(it) }) }
      Unit
    }

    AsyncFunction("setImmersive") { enabled: Boolean ->
      val window = appContext.currentActivity?.window ?: return@AsyncFunction false
      val controller = WindowInsetsControllerCompat(window, window.decorView)
      if (enabled) {
        controller.hide(WindowInsetsCompat.Type.systemBars())
        controller.systemBarsBehavior =
          WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
      } else {
        controller.show(WindowInsetsCompat.Type.systemBars())
      }
      true
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("runInPage") { target: String, script: String, promise: Promise ->
      val page = appContext.currentActivity?.let { findShellPage(it, target) }
      if (page == null) {
        promise.resolve(null)
      } else {
        page.evaluateJavascript(script) { result -> promise.resolve(result) }
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("moveNativeFocus") { direction: String ->
      appContext.currentActivity?.let { PadFocusFallback.move(it, direction) } ?: "no-activity"
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("activateNativeFocus") {
      appContext.currentActivity?.let { PadFocusFallback.activate(it) } ?: "no-activity"
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("scrollNativeBy") { deltaDp: Double ->
      appContext.currentActivity?.let { PadFocusFallback.scroll(it, deltaDp) } ?: "no-activity"
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("setKeyboard") { target: String, shown: Boolean ->
      val activity = appContext.currentActivity ?: return@AsyncFunction
      val window = activity.window
      val controller = WindowInsetsControllerCompat(window, window.decorView)
      if (shown) {
        findShellPage(activity, target)?.requestFocus()
        controller.show(WindowInsetsCompat.Type.ime())
      } else {
        controller.hide(WindowInsetsCompat.Type.ime())
      }
    }.runOnQueue(Queues.MAIN)

    // The system Back, so a page that claims it steps back inside itself.
    AsyncFunction("pressBack") {
      // React Native listens here; its dispatcher callback can be off.
      @Suppress("DEPRECATION")
      appContext.currentActivity?.onBackPressed()
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("deleteWordBefore") {
      val field = TextInputWordDelete.visibleField(appContext.currentActivity?.currentFocus)
      field?.let { TextInputWordDelete.deleteWordBefore(it) }
      field != null
    }.runOnQueue(Queues.MAIN)

    // A backgrounded app gets no release for a button held as it left.
    OnActivityEntersBackground {
      main.post { session?.reset() }
    }

    // The activity may have been re-created since the tap was installed.
    OnActivityEntersForeground {
      main.post { appContext.currentActivity?.let { session?.attach(it) } }
    }

    OnActivityDestroys {
      main.post { session?.detach() }
    }

    OnDestroy {
      main.post { stopSession() }
    }
  }

  private fun inputManager(): InputManager? =
    appContext.reactContext?.getSystemService(Context.INPUT_SERVICE) as? InputManager

  private fun startSession() {
    if (!PadCore.available) return
    val current = session ?: PadSession(this).also { created ->
      theme?.let(created::setTheme)
      arrangements?.let(created::arrange)
      session = created
    }
    if (deviceListener == null) {
      val listener = object : InputManager.InputDeviceListener {
        override fun onInputDeviceAdded(deviceId: Int) = current.refreshDevices()
        override fun onInputDeviceRemoved(deviceId: Int) = current.refreshDevices()
        override fun onInputDeviceChanged(deviceId: Int) = current.refreshDevices()
      }
      inputManager()?.registerInputDeviceListener(listener, main)
      deviceListener = listener
    }
    appContext.currentActivity?.let { current.attach(it) }
  }

  private fun stopSession() {
    deviceListener?.let { inputManager()?.unregisterInputDeviceListener(it) }
    deviceListener = null
    session?.destroy()
    session = null
  }

  override fun intent(intent: JSONObject) {
    // A later session must not go back to an older arrangement.
    if (intent.optString("type") == "wheel.arranged") arrangements = intent.optJSONObject("arrangements")
    sendEvent(EVENT_INTENT, intent.toMap())
  }

  override fun devices(devices: List<InputDevice>) = sendEvent(
    EVENT_DEVICES,
    mapOf("devices" to devices.map { mapOf("id" to it.id, "name" to it.name) })
  )

  override fun wheel(open: Boolean) = sendEvent(EVENT_WHEEL, mapOf("open" to open))

  private fun JSONObject.toMap(): Map<String, Any?> =
    keys().asSequence().associateWith { plain(get(it)) }

  private fun plain(value: Any?): Any? = when (value) {
    JSONObject.NULL -> null
    is JSONObject -> value.toMap()
    is JSONArray -> (0 until value.length()).map { plain(value.get(it)) }
    else -> value
  }

  private companion object {
    const val EVENT_INTENT = "onPadIntent"
    const val EVENT_DEVICES = "onPadDevices"
    const val EVENT_WHEEL = "onPadWheel"
  }
}
