package com.growwithyou.storage

import android.content.ClipData
import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ResolveInfo
import android.graphics.Bitmap
import android.graphics.Canvas
import android.net.Uri
import android.os.Build
import android.os.PersistableBundle
import android.provider.Telephony
import android.util.Base64
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.growwithyou.R
import java.io.ByteArrayOutputStream

internal class FamilyInvitationShare(private val context: ReactApplicationContext) {
  private val packages = context.packageManager
  private data class Target(val receiver: ResolveInfo, val name: String, val subtitle: String, val sms: Boolean = false)

  private fun invitationIntent() = Intent(Intent.ACTION_SEND).setType("text/plain")
  private fun smsIntent() = Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:"))

  @Suppress("DEPRECATION")
  private fun receivers(intent: Intent): List<ResolveInfo> =
    packages.queryIntentActivities(intent, PackageManager.MATCH_DEFAULT_ONLY).filter { info ->
      val receiver = info.activityInfo
      receiver.exported && receiver.packageName != context.packageName &&
        (receiver.permission == null || context.checkSelfPermission(receiver.permission) == PackageManager.PERMISSION_GRANTED)
    }

  private fun directTargets(): List<Target> {
    val byPackage = receivers(invitationIntent()).groupBy { it.activityInfo.packageName }
    val smsPackage = Telephony.Sms.getDefaultSmsPackage(context)
    val sms = smsPackage?.let { name -> receivers(smsIntent().setPackage(name)).firstOrNull() }
    return listOfNotNull(
      byPackage[WECHAT]?.firstOrNull { it.activityInfo.name == "com.tencent.mm.ui.tools.ShareImgUI" }
        ?.let { Target(it, "微信", "发给朋友") },
      byPackage["com.tencent.mobileqq"]?.firstOrNull { it.activityInfo.name == "com.tencent.mobileqq.activity.JumpActivity" }
        ?.let { Target(it, "QQ", "发给好友") },
      sms?.let { Target(it, "短信", "发送短信", sms = true) },
      byPackage["com.ss.android.lark"]?.firstOrNull(::isContactShare)?.let { Target(it, "飞书", "发给联系人") },
      byPackage["com.alibaba.android.rimet"]?.firstOrNull(::isContactShare)?.let { Target(it, "钉钉", "发给联系人") },
    )
  }

  private fun isContactShare(info: ResolveInfo): Boolean =
    !nonChatShare.containsMatchIn("${info.activityInfo.name} ${info.loadLabel(packages)}")

  private fun component(info: ResolveInfo) =
    ComponentName(info.activityInfo.packageName, info.activityInfo.name)

  private fun iconUri(info: ResolveInfo): String? = runCatching {
    val icon = info.loadIcon(packages)
    val size = 96
    val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    icon.setBounds(0, 0, size, size)
    icon.draw(Canvas(bitmap))
    val bytes = ByteArrayOutputStream()
    bitmap.compress(Bitmap.CompressFormat.PNG, 100, bytes)
    "data:image/png;base64," + Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP)
  }.getOrNull()

  fun targets(promise: Promise) {
    try {
      val targets = Arguments.createArray().apply {
        directTargets().forEach { target ->
          pushMap(Arguments.createMap().apply {
            putString("id", component(target.receiver).flattenToString())
            putString("name", target.name)
            putString("subtitle", target.subtitle)
            iconUri(target.receiver)?.let { putString("icon", it) }
          })
        }
      }
      promise.resolve(Arguments.createMap().apply {
        putArray("targets", targets)
        putBoolean("canOpenWeChat", packages.getLaunchIntentForPackage(WECHAT) != null)
      })
    } catch (_: Exception) {
      promise.reject("FAMILY_SHARE_TARGETS", "暂时无法加载分享应用")
    }
  }

  fun share(message: String, promise: Promise, targetId: String? = null) {
    val activity = context.currentActivity
    if (activity == null) {
      promise.reject("FAMILY_SHARE", "请打开伴宝成长后再试一次")
      return
    }
    activity.runOnUiThread {
      try {
        val invitation = invitationIntent().apply {
          putExtra(Intent.EXTRA_TITLE, context.getString(R.string.family_invite_title))
          putExtra(Intent.EXTRA_TEXT, message)
        }
        if (targetId == null) {
          activity.startActivity(Intent.createChooser(invitation, null))
        } else {
          val target = directTargets().firstOrNull { component(it.receiver).flattenToString() == targetId }
          if (target == null) {
            promise.reject("FAMILY_SHARE_TARGET", "这个应用已不可用，可以复制邀请或选择更多应用")
            return@runOnUiThread
          }
          val outgoing = if (target.sms) smsIntent().putExtra("sms_body", message) else invitation
          activity.startActivity(outgoing.setComponent(component(target.receiver)))
        }
        promise.resolve(null)
      } catch (_: Exception) {
        promise.reject("FAMILY_SHARE", "暂时无法分享邀请码，请重试")
      }
    }
  }

  fun openWeChat(promise: Promise) {
    context.runOnUiQueueThread {
      try {
        val activity = context.currentActivity
        val launch = packages.getLaunchIntentForPackage(WECHAT)
        if (activity == null || launch == null) {
          promise.reject("FAMILY_SHARE_TARGET", "暂时无法打开微信，邀请仍在剪贴板")
          return@runOnUiQueueThread
        }
        activity.startActivity(launch)
        promise.resolve(null)
      } catch (_: Exception) {
        promise.reject("FAMILY_SHARE_TARGET", "暂时无法打开微信，邀请仍在剪贴板")
      }
    }
  }

  fun copy(message: String, promise: Promise, label: String? = null) {
    context.runOnUiQueueThread {
      try {
        val clip = ClipData.newPlainText(label ?: context.getString(R.string.family_invite_title), message)
        if (Build.VERSION.SDK_INT >= 33) {
          clip.description.extras = PersistableBundle().apply {
            putBoolean(ClipDescription.EXTRA_IS_SENSITIVE, true)
          }
        }
        context.getSystemService(ClipboardManager::class.java).setPrimaryClip(clip)
        promise.resolve(null)
      } catch (_: Exception) {
        promise.reject("FAMILY_COPY", "复制失败，请重试")
      }
    }
  }

  private companion object {
    const val WECHAT = "com.tencent.mm"
    val nonChatShare = Regex(
      "收藏|电脑|闪传|大文件|朋友圈|空间|备忘|打印|网盘|云盘|钉盘|favorite|collection|" +
        "timeline|qzone|notes|print|cloud|drive|computer|desktop|largefile",
      RegexOption.IGNORE_CASE,
    )
  }
}
