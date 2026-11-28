package expo.modules.stashshare

import android.content.Intent
import android.os.Build
import android.os.Bundle
import androidx.core.view.WindowCompat
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultReactActivityDelegate

// Hosts the "share" React root over the app that shared. The sheet draws its own
// scrim and motion, so every system transition is switched off (motion-spec 2.1).
class ShareActivity : ReactActivity() {
  companion object {
    const val ACTION_SAVE_CLIPBOARD = "app.stash.SAVE_CLIPBOARD"
  }

  override fun getMainComponentName(): String = "share"

  // A share that lands while a sheet is still leaving would otherwise be dropped:
  // restart with it so the new sheet reads the new intent.
  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    recreate()
  }

  override fun createReactActivityDelegate(): ReactActivityDelegate =
    DefaultReactActivityDelegate(this, mainComponentName, true)

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
    WindowCompat.setDecorFitsSystemWindows(window, false)
    if (Build.VERSION.SDK_INT >= 29) window.isNavigationBarContrastEnforced = false
    if (Build.VERSION.SDK_INT >= 34) {
      overrideActivityTransition(OVERRIDE_TRANSITION_OPEN, 0, 0)
      overrideActivityTransition(OVERRIDE_TRANSITION_CLOSE, 0, 0)
    } else {
      @Suppress("DEPRECATION")
      overridePendingTransition(0, 0)
    }
  }

  override fun finish() {
    super.finish()
    if (Build.VERSION.SDK_INT < 34) {
      @Suppress("DEPRECATION")
      overridePendingTransition(0, 0)
    }
  }
}
