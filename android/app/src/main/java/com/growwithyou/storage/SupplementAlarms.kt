package com.growwithyou.storage

import android.Manifest
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import com.growwithyou.MainActivity
import org.json.JSONObject
import java.util.UUID

internal data class SupplementAlert(
  val id: String,
  val token: String,
  val at: Long,
  val baby: String,
  val expectedAmount: Double? = null,
)

internal object SupplementAlarms {
  private const val TRIGGER = "com.growwithyou.SUPPLEMENT_TRIGGER"
  private const val STOP = "com.growwithyou.SUPPLEMENT_STOP"
  private const val SNOOZE = "com.growwithyou.SUPPLEMENT_SNOOZE"
  private const val NOTIFICATION_CHANNEL = "supplement-notifications"
  private const val ALARM_CHANNEL = "supplement-alarms"
  private const val ALARM_STATUS_CHANNEL = "supplement-alarm-status"
  private const val NOTIFICATION = 2
  internal const val RINGING_NOTIFICATION = 3
  private const val TOKEN = "token"
  private const val TIME = "at"
  private const val BABY = "baby"
  private const val AMOUNT = "expectedAmount"

  private fun preferences(context: Context) =
    context.getSharedPreferences("supplement-device", Context.MODE_PRIVATE)
  private fun snoozes(context: Context) =
    context.getSharedPreferences("supplement-snoozes", Context.MODE_PRIVATE)

  fun pendingSnoozes(context: Context): List<JSONObject> =
    snoozes(context).all.values.mapNotNull { value ->
      (value as? String)?.let { runCatching { JSONObject(it) }.getOrNull() }
    }

  private fun triggerTime(context: Context, id: String, schedule: JSONObject): Long {
    val delayed = snoozes(context).getString(id, null)?.let { JSONObject(it) }
    return if (delayed?.optString(TOKEN) == schedule.optString(TOKEN)) delayed.optLong(TIME)
      else schedule.optLong(TIME)
  }

  fun deviceId(context: Context): String {
    val settings = preferences(context)
    return settings.getString("deviceId", null) ?: UUID.randomUUID().toString().also {
      settings.edit().putString("deviceId", it).apply()
    }
  }

  fun enabled(context: Context): Boolean? {
    val settings = preferences(context)
    return if (settings.contains("enabled")) settings.getBoolean("enabled", false) else null
  }

  fun setEnabled(context: Context, value: Boolean) {
    check(preferences(context).edit().putBoolean("enabled", value).commit())
  }

  fun notificationsAllowed(context: Context): Boolean =
    (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
      context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) &&
      context.getSystemService(NotificationManager::class.java).areNotificationsEnabled()

  fun exactAlarmsAllowed(context: Context): Boolean =
    Build.VERSION.SDK_INT < Build.VERSION_CODES.S ||
      context.getSystemService(AlarmManager::class.java).canScheduleExactAlarms()

  private fun localSchedule(context: Context, reminder: JSONObject): JSONObject? {
    if (reminder.optBoolean("completed")) return null
    val schedule = reminder.optJSONObject("supplement") ?: return null
    val local = enabled(context) ?: (schedule.optString("deviceId") == deviceId(context))
    val mode = schedule.optString("mode")
    if (!local || mode !in listOf("alarm", "notification") || schedule.optString(TOKEN).isBlank()) return null
    return schedule
  }

  private fun broadcast(context: Context, id: String, action: String) =
    Intent(context, ReminderReceiver::class.java).setAction(action).setData(
      Uri.Builder().scheme("growwithyou").authority("supplement-alarm").appendPath(id).build(),
    )

  fun schedule(context: Context, reminder: JSONObject) {
    val schedule = localSchedule(context, reminder) ?: return
    val id = reminder.getString("id")
    val at = triggerTime(context, id, schedule)
    if (at <= System.currentTimeMillis() || !notificationsAllowed(context)) return
    val isAlarm = schedule.optString("mode") == "alarm"
    val exact = exactAlarmsAllowed(context)
    if (isAlarm && !exact) return
    val token = schedule.getString(TOKEN)
    val manager = context.getSystemService(AlarmManager::class.java)
    val pending = PendingIntent.getBroadcast(
      context, 0, broadcast(context, id, TRIGGER).putExtra(TIME, at).putExtra(TOKEN, token),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    when {
      isAlarm -> manager.setAlarmClock(AlarmManager.AlarmClockInfo(at,
        open(context, SupplementAlert(id, token, at, ""), "details")), pending)
      exact -> manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending)
      else -> manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending)
    }
  }

  fun cancel(context: Context, id: String) {
    snoozes(context).edit().remove(id).apply()
    PendingIntent.getBroadcast(
      context, 0, broadcast(context, id, TRIGGER),
      PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE,
    )?.let {
      context.getSystemService(AlarmManager::class.java).cancel(it)
      it.cancel()
    }
    context.getSystemService(NotificationManager::class.java).cancel(id, NOTIFICATION)
    SupplementRingingService.dismiss(id)
  }

  fun handle(context: Context, store: EncryptedStore, intent: Intent): Boolean {
    if (intent.action != STOP && intent.action != SNOOZE && intent.action != TRIGGER) return false
    val id = intent.data?.lastPathSegment ?: return true
    val token = intent.getStringExtra(TOKEN) ?: return true
    if (intent.action == STOP) {
      SupplementRingingService.dismiss(id, token)
      return true
    }
    val reminder = store.reminder(id) ?: return true
    val schedule = localSchedule(context, reminder) ?: return true
    val at = triggerTime(context, id, schedule)
    if (schedule.optString(TOKEN) != token || intent.getLongExtra(TIME, 0) != at ||
      System.currentTimeMillis() < at || !notificationsAllowed(context)) return true
    if (intent.action == SNOOZE) {
      if (schedule.optString("mode") != "alarm" || !exactAlarmsAllowed(context)) return true
      val next = JSONObject().put("id", id).put(TOKEN, token).put(TIME, System.currentTimeMillis() + 600000)
      if (snoozes(context).edit().putString(id, next.toString()).commit()) {
        try {
          schedule(context, reminder)
          SupplementRingingService.dismiss(id, token)
        } catch (error: SecurityException) {
          snoozes(context).edit().remove(id).apply()
          android.util.Log.w("GrowSupplement", "Could not snooze the supplement alarm", error)
        }
      }
      return true
    }
    val profile = store.baby(reminder.optString("babyId")) ?: return true
    val name = profile.optString("nickname").ifBlank { profile.optString("name").ifBlank { "宝宝" } }
    val amount = schedule.optDouble(AMOUNT).takeIf { it.isFinite() && it > 0 }
    val alert = SupplementAlert(id, token, at, name, amount)
    if (schedule.optString("mode") == "alarm") {
      val service = putAlert(Intent(context, SupplementRingingService::class.java), alert)
      try {
        androidx.core.content.ContextCompat.startForegroundService(context, service)
      } catch (error: IllegalStateException) {
        android.util.Log.w("GrowSupplement", "Could not start supplement alarm", error)
      }
    } else {
      notifyOnce(context, alert)
    }
    return true
  }

  fun isCurrentAlarm(context: Context, store: EncryptedStore, alert: SupplementAlert): Boolean {
    val reminder = store.reminder(alert.id) ?: return false
    val schedule = localSchedule(context, reminder) ?: return false
    return schedule.optString("mode") == "alarm" && schedule.optString(TOKEN) == alert.token &&
      triggerTime(context, alert.id, schedule) == alert.at && notificationsAllowed(context)
  }

  fun putAlert(intent: Intent, alert: SupplementAlert): Intent =
    intent.putExtra("id", alert.id).putExtra(TOKEN, alert.token)
      .putExtra(TIME, alert.at).putExtra(BABY, alert.baby)
      .putExtra(AMOUNT, alert.expectedAmount ?: Double.NaN)

  fun readAlert(intent: Intent?): SupplementAlert? {
    val id = intent?.getStringExtra("id") ?: return null
    val token = intent.getStringExtra(TOKEN) ?: return null
    return SupplementAlert(id, token, intent.getLongExtra(TIME, 0), intent.getStringExtra(BABY).orEmpty(),
      intent.getDoubleExtra(AMOUNT, Double.NaN).takeIf { it.isFinite() && it > 0 })
  }

  fun amountLabel(alert: SupplementAlert) =
    alert.expectedAmount?.let { "${it.toString().removeSuffix(".0")} mL" }

  fun appIntent(context: Context, alert: SupplementAlert, action: String) =
    Intent(Intent.ACTION_VIEW, Uri.Builder().scheme("growwithyou").authority("supplement")
      .appendPath(alert.id).appendPath(alert.token).appendPath(action).build(), context, MainActivity::class.java)
      .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)

  private fun open(context: Context, alert: SupplementAlert, action: String) =
    PendingIntent.getActivity(context, 0, appIntent(context, alert, action), PendingIntent.FLAG_IMMUTABLE)

  private fun stop(context: Context, alert: SupplementAlert) =
    PendingIntent.getBroadcast(context, 0, broadcast(context, alert.id, STOP)
      .setData(Uri.Builder().scheme("growwithyou").authority("supplement-alarm")
        .appendPath(alert.token).appendPath(alert.id).build())
      .putExtra(TOKEN, alert.token), PendingIntent.FLAG_IMMUTABLE)

  fun snoozeIntent(context: Context, alert: SupplementAlert): Intent =
    broadcast(context, alert.id, SNOOZE).setData(Uri.Builder().scheme("growwithyou")
      .authority("supplement-alarm").appendPath(alert.token).appendPath(alert.at.toString())
      .appendPath(alert.id).build()).putExtra(TOKEN, alert.token).putExtra(TIME, alert.at)

  internal fun ringingIntent(context: Context, alert: SupplementAlert): Intent =
    putAlert(Intent(context, SupplementAlarmActivity::class.java), alert)
      .setData(Uri.Builder().scheme("growwithyou").authority("ringing")
        .appendPath(alert.id).appendPath(alert.token).appendPath(alert.at.toString()).build())

  private fun openRinging(context: Context, alert: SupplementAlert): PendingIntent =
    PendingIntent.getActivity(context, 0, ringingIntent(context, alert)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE)

  private fun channel(context: Context, id: String): String {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val name = when (id) {
        ALARM_STATUS_CHANNEL -> "补奶闹钟运行状态"
        ALARM_CHANNEL -> "补奶闹钟"
        else -> "补奶通知"
      }
      val importance = if (id == ALARM_STATUS_CHANNEL) NotificationManager.IMPORTANCE_LOW
        else NotificationManager.IMPORTANCE_HIGH
      context.getSystemService(NotificationManager::class.java).createNotificationChannel(
        NotificationChannel(id, name, importance).apply {
          if (id != NOTIFICATION_CHANNEL) {
            setSound(null, null)
          } else {
            setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
              AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build())
          }
        },
      )
    }
    return id
  }

  private fun builder(context: Context, alert: SupplementAlert, channelId: String) =
    NotificationCompat.Builder(context, channel(context, channelId))
      .setSmallIcon(android.R.drawable.ic_popup_reminder)
      .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
      .setWhen(alert.at)

  private fun notifyOnce(context: Context, alert: SupplementAlert) {
    val notification = builder(context, alert, NOTIFICATION_CHANNEL)
      .setContentTitle(listOfNotNull("${alert.baby} · 补奶提醒", amountLabel(alert)).joinToString(" · "))
      .setContentText("到补奶提醒时间了")
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setCategory(NotificationCompat.CATEGORY_REMINDER)
      .setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION))
      .setContentIntent(open(context, alert, "open"))
      .addAction(0, "去喂养", open(context, alert, "open"))
      .addAction(0, "已补完", open(context, alert, "complete"))
      .setAutoCancel(true)
      .build()
    context.getSystemService(NotificationManager::class.java).notify(alert.id, NOTIFICATION, notification)
  }

  fun ringingNotification(context: Context, alert: SupplementAlert, locked: Boolean): Notification {
    val openRinging = openRinging(context, alert)
    val manager = context.getSystemService(NotificationManager::class.java)
    val fullScreen = locked && (Build.VERSION.SDK_INT < 34 || manager.canUseFullScreenIntent())
    val channelId = if (fullScreen) ALARM_CHANNEL else ALARM_STATUS_CHANNEL
    val builder = builder(context, alert, channelId)
      .setContentTitle(listOfNotNull("${alert.baby} · 补奶闹钟", amountLabel(alert)).joinToString(" · "))
      .setContentText("正在响铃")
      .setCategory(NotificationCompat.CATEGORY_ALARM)
      .setOngoing(true)
      .setContentIntent(openRinging)
      .addAction(0, "延后 10 分钟", PendingIntent.getBroadcast(
        context, 0, snoozeIntent(context, alert), PendingIntent.FLAG_IMMUTABLE,
      ))
      .addAction(0, "停止", stop(context, alert))
    if (fullScreen) {
      builder.setPriority(NotificationCompat.PRIORITY_HIGH).setFullScreenIntent(openRinging, true)
    } else {
      builder.setPriority(NotificationCompat.PRIORITY_LOW).setSilent(true)
        .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_DEFERRED)
    }
    return builder.build()
  }
}
