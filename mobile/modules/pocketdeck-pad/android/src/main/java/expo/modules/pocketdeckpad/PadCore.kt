package expo.modules.pocketdeckpad

import android.util.Log

/** The Rust core (`../rust/pad-core`): one JSON request, one JSON reply. */
object PadCore {
  /** False when `libpad_core.so` cannot load; the app then runs as plain Orca. */
  val available: Boolean = try {
    System.loadLibrary("pad_core")
    true
  } catch (error: UnsatisfiedLinkError) {
    Log.w("PocketdeckPad", "pad core unavailable: ${error.message}")
    false
  }

  external fun create(): Long
  external fun request(handle: Long, json: String): String
  external fun destroy(handle: Long)
}
