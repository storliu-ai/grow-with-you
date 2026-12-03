package com.growwithyou.storage

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.common.LifecycleState
import com.facebook.react.modules.core.DeviceEventManagerModule

internal class FamilyInvitationShare(private val context: ReactApplicationContext) : LifecycleEventListener {
  private val callback = Intent("${context.packageName}.FAMILY_INVITATION_SHARED").setPackage(context.packageName)
  private var selected = false
  private val receiver = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
      selected = true
      if (this@FamilyInvitationShare.context.lifecycleState == LifecycleState.RESUMED) notifySelection()
    }
  }

  init {
    ContextCompat.registerReceiver(context, receiver, IntentFilter(callback.action), ContextCompat.RECEIVER_NOT_EXPORTED)
    context.addLifecycleEventListener(this)
  }

  fun share(message: String, promise: Promise) {
    val activity = context.currentActivity
    if (activity == null) {
      promise.reject("FAMILY_SHARE", "请打开伴宝成长后再试一次")
      return
    }
    activity.runOnUiThread {
      val result = PendingIntent.getBroadcast(
        context, 0, callback,
        PendingIntent.FLAG_ONE_SHOT or PendingIntent.FLAG_CANCEL_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
      try {
        val invitation = Intent(Intent.ACTION_SEND).apply {
          type = "text/plain"
          putExtra(Intent.EXTRA_TEXT, message)
        }
        activity.startActivity(Intent.createChooser(invitation, null, result.intentSender))
        promise.resolve(null)
      } catch (_: Exception) {
        result.cancel()
        promise.reject("FAMILY_SHARE", "暂时无法分享邀请码，请重试")
      }
    }
  }

  private fun notifySelection() {
    if (!selected) return
    selected = false
    context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit("growFamilyInvitationShared", null)
  }

  override fun onHostResume() = notifySelection()
  override fun onHostPause() = Unit
  override fun onHostDestroy() { selected = false }

  fun invalidate() {
    context.removeLifecycleEventListener(this)
    context.unregisterReceiver(receiver)
  }
}
