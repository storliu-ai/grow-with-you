package com.growwithyou.storage

import android.app.Activity
import android.app.NotificationManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.CalendarContract
import android.provider.Settings
import android.view.HapticFeedbackConstants
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager
import com.growwithyou.BuildConfig
import org.json.JSONObject
import java.util.Calendar
import java.util.TimeZone

class LocalDataPackage : ReactPackage {
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> =
    listOf(LocalDataModule(context), FamilyPeerModule(context))

  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}

internal class LocalDataModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  private val store by lazy { EncryptedStore(context) }

  private data class Picker(
    val request: Int,
    val promise: Promise,
    val fallback: String,
    val action: (Uri) -> Any?,
  )
  private var picker: Picker? = null
  private val listener = object : BaseActivityEventListener() {
    override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
      val pending = picker?.takeIf { it.request == requestCode } ?: return
      picker = null
      val uri = data?.data
      if (resultCode != Activity.RESULT_OK || uri == null) {
        pending.promise.resolve(null)
      } else {
        perform(pending.promise, pending.fallback) { pending.action(uri) }
      }
    }
  }
  init { context.addActivityEventListener(listener) }

  override fun getName() = "GrowLocalData"

  override fun getConstants(): Map<String, Any> = mapOf(
    "appVersion" to BuildConfig.VERSION_NAME,
    "appBuild" to BuildConfig.VERSION_CODE,
  )

  @ReactMethod
  fun copyAppVersion(promise: Promise) {
    reactApplicationContext.runOnUiQueueThread {
      try {
        val text = "伴宝成长 v${BuildConfig.VERSION_NAME} (Build ${BuildConfig.VERSION_CODE})"
        reactApplicationContext.getSystemService(ClipboardManager::class.java)
          .setPrimaryClip(ClipData.newPlainText("版本信息", text))
        promise.resolve(null)
      } catch (_: Exception) {
        promise.reject("APP_VERSION_COPY", "复制失败，请重试")
      }
    }
  }

  @ReactMethod
  fun confirmCareRecord() {
    val activity = reactApplicationContext.currentActivity ?: return
    activity.runOnUiThread {
      // Use the platform's touch feedback preference and built-in effect.
      activity.window.decorView.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
    }
  }

  private fun perform(promise: Promise, fallback: String, action: () -> Any?) {
    localDataExecutor.execute {
      try {
        promise.resolve(action())
      } catch (error: Exception) {
        promise.reject("LOCAL_DATA_ERROR", fallback)
      } catch (error: LinkageError) {
        promise.reject("LOCAL_DATA_UNAVAILABLE", "无法加载加密数据库")
      }
    }
  }

  private fun updateAlarms(action: () -> Unit) {
    runCatching(action).onFailure { error ->
      android.util.Log.w("GrowReminders", "Could not update reminder alarms", error)
    }
  }

  @ReactMethod fun read(promise: Promise) =
    perform(promise, "无法打开本机加密数据库") {
      val data = store.read()
      updateAlarms { store.reminders().forEach { ReminderAlarms.schedule(reactApplicationContext, it) } }
      data
    }

  @ReactMethod fun applyChanges(changes: String, promise: Promise) =
    perform(promise, "这次记录未保存，请重试") {
      val ids = store.applyChanges(changes)
      updateAlarms {
        for (id in ids) {
          ReminderAlarms.cancel(reactApplicationContext, id)
          store.reminder(id)?.let { ReminderAlarms.schedule(reactApplicationContext, it) }
        }
      }
      null
    }

  private fun supplementDevice() = Arguments.createMap().apply {
    val context = reactApplicationContext
    putString("deviceId", SupplementAlarms.deviceId(context))
    SupplementAlarms.enabled(context)?.let { putBoolean("enabled", it) }
    putBoolean("notifications", SupplementAlarms.notificationsAllowed(context))
    putBoolean("exactAlarms", SupplementAlarms.exactAlarmsAllowed(context))
    putBoolean("fullScreenAlarms", Build.VERSION.SDK_INT < 34 ||
      context.getSystemService(NotificationManager::class.java).canUseFullScreenIntent())
    putArray("snoozes", Arguments.createArray().apply {
      SupplementAlarms.pendingSnoozes(context).forEach { snooze ->
        pushMap(Arguments.createMap().apply {
          putString("id", snooze.getString("id"))
          putString("token", snooze.getString("token"))
          putDouble("at", snooze.getLong("at").toDouble())
        })
      }
    })
  }

  @ReactMethod fun getSupplementDevice(promise: Promise) =
    perform(promise, "无法读取本机补奶提醒设置") { supplementDevice() }

  @ReactMethod fun setSupplementEnabled(enabled: Boolean, promise: Promise) =
    perform(promise, "无法保存本机补奶提醒设置") {
      val context = reactApplicationContext
      val reminders = store.reminders().filter { it.has("supplement") }
      SupplementAlarms.setEnabled(context, enabled)
      updateAlarms {
        reminders.forEach {
          SupplementAlarms.cancel(context, it.getString("id"))
          if (enabled) SupplementAlarms.schedule(context, it)
        }
      }
      supplementDevice()
    }

  @ReactMethod fun openSupplementAlarmSettings(promise: Promise) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
      promise.resolve(null)
      return
    }
    openSupplementSettings(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, promise)
  }

  @ReactMethod fun openSupplementFullScreenSettings(promise: Promise) {
    if (Build.VERSION.SDK_INT < 34) {
      promise.resolve(null)
      return
    }
    openSupplementSettings(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, promise)
  }

  private fun openSupplementSettings(action: String, promise: Promise) {
    reactApplicationContext.runOnUiQueueThread {
      try {
        val context = reactApplicationContext
        checkNotNull(context.currentActivity).startActivity(Intent(
          action, Uri.parse("package:${context.packageName}"),
        ))
        promise.resolve(null)
      } catch (error: Exception) {
        promise.reject("SUPPLEMENT_SETTINGS", "无法打开闹钟设置", error)
      }
    }
  }

  @ReactMethod fun stopSupplementAlarm(id: String, token: String, promise: Promise) {
    SupplementRingingService.dismiss(id, token)
    promise.resolve(null)
  }

  @ReactMethod fun replace(data: String, promise: Promise) =
    perform(promise, "恢复失败，原有记录仍可使用") {
      val previous = runCatching { store.reminders() }.getOrDefault(emptyList())
      store.replace(data)
      updateAlarms {
        previous.forEach { ReminderAlarms.cancel(reactApplicationContext, it.getString("id")) }
        store.reminders().forEach { ReminderAlarms.schedule(reactApplicationContext, it) }
      }
      null
    }

  private fun pick(
    intent: Intent,
    request: Int,
    promise: Promise,
    fallback: String = "无法读取或保存备份，请检查文件和密码",
    action: (Uri) -> Any?,
  ) {
    val activity = reactApplicationContext.currentActivity
    if (activity == null) {
      promise.reject("NO_ACTIVITY", "请在伴宝成长页面打开文件")
      return
    }
    activity.runOnUiThread {
      if (picker != null) {
        promise.reject("PICKER_BUSY", "请先完成当前文件选择")
      } else {
        try {
          picker = Picker(request, promise, fallback, action)
          activity.startActivityForResult(intent, request)
        } catch (error: Exception) {
          picker = null
          promise.reject("PICKER_UNAVAILABLE", "无法打开系统文件选择器")
        }
      }
    }
  }

  @ReactMethod fun selectAvatarPhoto(promise: Promise) {
    val intent = PickVisualMedia().createIntent(
      reactApplicationContext, PickVisualMediaRequest(PickVisualMedia.ImageOnly),
    )
    pick(intent, 7133, promise, "无法读取这张照片，请尝试其他图片") { uri ->
      readAvatarPhoto(reactApplicationContext.contentResolver, uri)
    }
  }

  @ReactMethod fun addReminderToCalendar(title: String, date: String, minute: Int, promise: Promise) {
    val activity = reactApplicationContext.currentActivity
    val allDay = minute !in 0 until 24 * 60
    val zone = if (allDay) TimeZone.getTimeZone("UTC") else TimeZone.getDefault()
    val day = reminderCalendar(date, zone)
    if (activity == null || day == null) {
      promise.resolve(false)
      return
    }
    if (!allDay) {
      day.set(Calendar.HOUR_OF_DAY, minute / 60)
      day.set(Calendar.MINUTE, minute % 60)
    }
    val start = day.timeInMillis
    if (allDay) day.add(Calendar.DAY_OF_MONTH, 1)
    else day.add(Calendar.HOUR_OF_DAY, 1)
    val intent = Intent(Intent.ACTION_INSERT, CalendarContract.Events.CONTENT_URI)
      .putExtra(CalendarContract.Events.TITLE, title)
      .putExtra(CalendarContract.EXTRA_EVENT_ALL_DAY, allDay)
      .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, start)
      .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, day.timeInMillis)
    activity.runOnUiThread {
      try {
        activity.startActivity(intent)
        promise.resolve(true)
      } catch (_: android.content.ActivityNotFoundException) {
        promise.resolve(false)
      } catch (_: SecurityException) {
        promise.resolve(false)
      }
    }
  }

  @ReactMethod fun exportBackup(password: String, promise: Promise) {
    val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
      .setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE, "GrowWithYou-${System.currentTimeMillis()}.gwy")
    pick(intent, 7131, promise) { uri ->
      val data = JSONObject(store.read())
      val settings = data.getJSONArray("settings")
      for (index in 0 until settings.length()) {
        settings.getJSONObject(index).apply {
          remove("familyHost")
          remove("familyGuest")
          remove("familyDepartures")
        }
      }
      val encrypted = BackupFile.encrypt(data.toString(), password)
      checkNotNull(reactApplicationContext.contentResolver.openOutputStream(uri, "wt")).use { it.write(encrypted) }
      true
    }
  }

  @ReactMethod fun previewBackup(password: String, promise: Promise) {
    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
    pick(intent, 7132, promise) { uri ->
      val (createdAt, raw) = checkNotNull(reactApplicationContext.contentResolver.openInputStream(uri)).use {
        BackupFile.decrypt(it, password)
      }
      Arguments.createMap().apply {
        putDouble("createdAt", createdAt.toDouble())
        putString("data", raw)
      }
    }
  }

  @ReactMethod fun readLicenses(promise: Promise) =
    perform(promise, "无法读取开源许可") {
      reactApplicationContext.assets.open("sqlcipher-license.txt").bufferedReader().use { it.readText() }
    }

  @ReactMethod fun clear(promise: Promise) =
    perform(promise, "无法清除本机数据") {
      val previous = if (EncryptedStore.exists(reactApplicationContext)) {
        runCatching { store.reminders() }.getOrDefault(emptyList())
      } else {
        emptyList()
      }
      store.clear()
      updateAlarms {
        previous.forEach { ReminderAlarms.cancel(reactApplicationContext, it.getString("id")) }
      }
      null
    }

  override fun invalidate() {
    reactApplicationContext.removeActivityEventListener(listener)
    localDataExecutor.execute { store.close() }
    super.invalidate()
  }
}
