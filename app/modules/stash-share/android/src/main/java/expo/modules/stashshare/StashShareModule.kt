package expo.modules.stashshare

import android.app.StatusBarManager
import android.content.ComponentName
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.drawable.Icon
import android.media.ExifInterface
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.provider.OpenableColumns
import android.view.HapticFeedbackConstants
import android.view.ViewTreeObserver
import android.webkit.MimeTypeMap
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.UUID

/** The library's per-file ceiling (worker/src/index.ts MAX_MEDIA, Cloudflare's request limit). */
private const val MAX_FILE_BYTES = 100L * 1024 * 1024

class StashShareModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("StashShare")

    // Reads what was shared into the current ShareActivity. Streams are copied into
    // app storage now, because the content:// grant ends with the activity.
    AsyncFunction("readShare") {
      val activity = appContext.currentActivity as? ShareActivity ?: return@AsyncFunction null
      val intent = activity.intent ?: return@AsyncFunction null
      val referrer = activity.referrer?.host
      val stream: Uri? = if (Build.VERSION.SDK_INT >= 33) {
        intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
      } else {
        @Suppress("DEPRECATION")
        intent.getParcelableExtra(Intent.EXTRA_STREAM)
      } ?: intent.clipData?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.uri
      val media = stream?.let { copyMedia(activity, it, intent.type) }
      val tooBig = media?.get("tooBig") == true
      mapOf(
        "action" to intent.action,
        "type" to intent.type,
        "text" to (intent.getCharSequenceExtra(Intent.EXTRA_TEXT) ?: intent.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT))?.toString(),
        "subject" to intent.getStringExtra(Intent.EXTRA_SUBJECT),
        "referrer" to referrer,
        "media" to media.takeUnless { tooBig },
        "tooBig" to tooBig
      )
    }

    // Android 10+ answers clipboard reads only for the window with focus, which can land long after
    // resume (a Quick Settings tile's activity waits for the shade to close). True once it has focus.
    AsyncFunction("waitForFocus") { timeoutMs: Int, promise: Promise ->
      val activity = appContext.currentActivity ?: return@AsyncFunction promise.resolve(false)
      activity.runOnUiThread {
        val view = activity.window.decorView
        if (view.hasWindowFocus()) return@runOnUiThread promise.resolve(true)
        var done = false
        lateinit var listener: ViewTreeObserver.OnWindowFocusChangeListener
        val finish = { focused: Boolean ->
          if (!done) {
            done = true
            view.viewTreeObserver.removeOnWindowFocusChangeListener(listener)
            promise.resolve(focused)
          }
        }
        listener = ViewTreeObserver.OnWindowFocusChangeListener { if (it) finish(true) }
        view.viewTreeObserver.addOnWindowFocusChangeListener(listener)
        view.postDelayed({ finish(false) }, timeoutMs.toLong())
      }
    }

    Function("close") {
      val activity = appContext.currentActivity ?: return@Function null
      activity.runOnUiThread { activity.finish() }
    }

    Function("openApp") {
      val activity = appContext.currentActivity ?: return@Function null
      val launch = activity.packageManager.getLaunchIntentForPackage(activity.packageName) ?: return@Function null
      activity.runOnUiThread {
        activity.startActivity(launch)
        activity.finish()
      }
    }

    // Settings > Quick Settings tile > Add: the system's own add-tile prompt (API 33+). True once the tile is in the panel.
    AsyncFunction("addTile") { promise: Promise ->
      val ctx = appContext.reactContext ?: return@AsyncFunction promise.resolve(false)
      if (Build.VERSION.SDK_INT >= 33) {
        ctx.getSystemService(StatusBarManager::class.java).requestAddTileService(
          ComponentName(ctx, SaveClipboardTile::class.java),
          "Save clipboard",
          Icon.createWithResource(ctx, R.drawable.ic_stash_tile),
          ctx.mainExecutor
        ) { result ->
          val added = result == StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ADDED ||
            result == StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ALREADY_ADDED
          if (added) SaveClipboardTile.setAdded(ctx, true)
          promise.resolve(added)
        }
      } else {
        promise.resolve(false)
      }
    }

    Function("tileAdded") {
      appContext.reactContext?.let { SaveClipboardTile.isAdded(it) } ?: false
    }

    // Exact constants from motion-spec; older devices fall back or stay silent.
    Function("haptic") { kind: String ->
      val activity = appContext.currentActivity ?: return@Function null
      val sdk = Build.VERSION.SDK_INT
      val constant = when (kind) {
        "confirm" -> if (sdk >= 30) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.CONTEXT_CLICK
        "threshold-on" -> if (sdk >= 34) HapticFeedbackConstants.GESTURE_THRESHOLD_ACTIVATE else null
        "threshold-off" -> if (sdk >= 34) HapticFeedbackConstants.GESTURE_THRESHOLD_DEACTIVATE else null
        "long-press" -> HapticFeedbackConstants.LONG_PRESS
        else -> null
      } ?: return@Function null
      activity.runOnUiThread { activity.window.decorView.performHapticFeedback(constant) }
    }
  }

  private fun copyMedia(activity: ShareActivity, uri: Uri, intentType: String?): Map<String, Any?>? {
    val resolver = activity.contentResolver
    val mime = resolver.getType(uri) ?: intentType ?: return null
    val kind = mime.substringBefore('/')
    if (kind != "image" && kind != "video" && kind != "audio") return null
    val ext = MimeTypeMap.getSingleton().getExtensionFromMimeType(mime) ?: if (kind == "image") "jpg" else "bin"
    val dir = File(activity.filesDir, "media").apply { mkdirs() }
    val id = UUID.randomUUID().toString()
    // Files go up to the library at most 100 MB (the Worker's MAX_MEDIA); bigger ones aren't copied at all.
    val size = resolver.query(uri, arrayOf(OpenableColumns.SIZE), null, null, null)?.use { c ->
      if (c.moveToFirst() && !c.isNull(0)) c.getLong(0) else null
    }
    if (size != null && size > MAX_FILE_BYTES) return mapOf("tooBig" to true)
    val file = File(dir, "$id.$ext")
    // No size from the provider: count while copying and stop at the limit.
    val copied = resolver.openInputStream(uri)?.use { input ->
      file.outputStream().use { out ->
        val buf = ByteArray(64 * 1024)
        var total = 0L
        while (true) {
          val n = input.read(buf)
          if (n < 0) break
          total += n
          if (total > MAX_FILE_BYTES) return@use false
          out.write(buf, 0, n)
        }
        true
      }
    } ?: return null
    if (!copied) { file.delete(); return mapOf("tooBig" to true) }
    val out = mutableMapOf<String, Any?>("uri" to Uri.fromFile(file).toString(), "mime" to mime)

    if (kind == "image") {
      val (w, h) = imageSize(file)
      out["width"] = w; out["height"] = h
      return out
    }
    // Video and audio: duration, size and a poster frame (or the embedded cover art) to show on the card.
    val mmr = MediaMetadataRetriever()
    try {
      mmr.setDataSource(file.path)
      out["duration"] = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull()
      out["title"] = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE)
      out["artist"] = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ARTIST)
      val poster: Bitmap? = if (kind == "video") mmr.getFrameAtTime(0) else mmr.embeddedPicture?.let { BitmapFactory.decodeByteArray(it, 0, it.size) }
      if (poster != null) {
        val thumb = File(dir, "$id-poster.jpg")
        thumb.outputStream().use { poster.compress(Bitmap.CompressFormat.JPEG, 85, it) }
        out["poster"] = Uri.fromFile(thumb).toString()
        out["width"] = poster.width; out["height"] = poster.height
      }
    } catch (_: Exception) {
      // An unreadable file still saves; it just has no poster.
    } finally {
      mmr.release()
    }
    return out
  }

  private fun imageSize(file: File): Pair<Int, Int> {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(file.path, bounds)
    val rotation = runCatching {
      ExifInterface(file.path).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
    }.getOrDefault(ExifInterface.ORIENTATION_NORMAL)
    val swap = rotation == ExifInterface.ORIENTATION_ROTATE_90 || rotation == ExifInterface.ORIENTATION_ROTATE_270 ||
      rotation == ExifInterface.ORIENTATION_TRANSPOSE || rotation == ExifInterface.ORIENTATION_TRANSVERSE
    return if (swap) bounds.outHeight to bounds.outWidth else bounds.outWidth to bounds.outHeight
  }
}
