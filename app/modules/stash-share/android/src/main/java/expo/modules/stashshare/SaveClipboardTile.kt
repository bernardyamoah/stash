package expo.modules.stashshare

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.service.quicksettings.TileService

class SaveClipboardTile : TileService() {
  // Android can't be asked whether a tile is in the panel, so remember it for Settings' "Add" row.
  override fun onTileAdded() = setAdded(this, true)
  override fun onTileRemoved() = setAdded(this, false)
  override fun onStartListening() = setAdded(this, true) // only a tile in the panel is ever listened to

  override fun onClick() {
    val intent = Intent(this, ShareActivity::class.java)
      .setAction(ShareActivity.ACTION_SAVE_CLIPBOARD)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    if (Build.VERSION.SDK_INT >= 34) {
      startActivityAndCollapse(PendingIntent.getActivity(this, 0, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
    } else {
      @Suppress("DEPRECATION")
      startActivityAndCollapse(intent)
    }
  }

  companion object {
    private fun prefs(ctx: Context) = ctx.getSharedPreferences("stash.tile", Context.MODE_PRIVATE)
    fun isAdded(ctx: Context) = prefs(ctx).getBoolean("added", false)
    fun setAdded(ctx: Context, on: Boolean) = prefs(ctx).edit().putBoolean("added", on).apply()
  }
}
