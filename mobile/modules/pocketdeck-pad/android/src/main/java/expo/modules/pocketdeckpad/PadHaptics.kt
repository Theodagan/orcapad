package expo.modules.pocketdeckpad

import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator

/** The core's haptic effects: "tick" (a wheel detent) or "pulse" (a toggle, a decision). */
internal fun playPadHaptic(context: Context, kind: String) {
  val vibrator = context.getSystemService(Vibrator::class.java) ?: return
  if (!vibrator.hasVibrator() || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
  vibrator.vibrate(
    when {
      // the maquette's panel rumble (70 ms); 40 ms was not felt
      kind == "pulse" -> VibrationEffect.createOneShot(70, 255)
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q ->
        VibrationEffect.createPredefined(VibrationEffect.EFFECT_TICK)
      else -> VibrationEffect.createOneShot(10, VibrationEffect.DEFAULT_AMPLITUDE)
    }
  )
}
