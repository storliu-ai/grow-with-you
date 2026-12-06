package com.growwithyou.storage

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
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
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.Executors

internal val localDataExecutor = Executors.newSingleThreadExecutor()

internal fun reminderCalendar(date: String, zone: TimeZone = TimeZone.getDefault()): Calendar? {
  val format = SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).apply {
    timeZone = zone
    isLenient = false
  }
  val parsed = runCatching { format.parse(date) }.getOrNull() ?: return null
  if (format.format(parsed) != date) return null
  return Calendar.getInstance(zone).apply { time = parsed }
}

internal object ReminderAlarms {
  private const val CHANNEL = "baby-reminders"
  private const val ALARM = "com.growwithyou.REMINDER_ALARM"
  private const val TRIGGER = "trigger"
  private const val NOTIFICATION_ID = 1

  private fun tag(id: String) = "baby-reminder/$id"

  private fun alarmIntent(context: Context, id: String) =
    Intent(context, ReminderReceiver::class.java).setAction(ALARM).setData(
      Uri.Builder().scheme("growwithyou").authority("alarm").appendPath(id).build(),
    )

  private fun triggerAt(reminder: JSONObject): Long? {
    if (reminder.optBoolean("completed")) return null
    val config = reminder.optJSONObject("notification") ?: return null
    val days = config.optInt("daysBefore", -1)
    val minute = config.optInt("minute", -1)
    if (days !in 0..30 || minute !in 0 until 24 * 60) return null
    val date = reminderCalendar(reminder.optString("date")) ?: return null
    date.add(Calendar.DAY_OF_MONTH, -days)
    date.set(Calendar.HOUR_OF_DAY, minute / 60)
    date.set(Calendar.MINUTE, minute % 60)
    return date.timeInMillis
  }

  fun schedule(context: Context, reminder: JSONObject) {
    if (reminder.has("supplement")) {
      SupplementAlarms.schedule(context, reminder)
      return
    }
    val trigger = triggerAt(reminder) ?: return
    if (trigger <= System.currentTimeMillis()) return
    val id = reminder.getString("id")
    val alarms = context.getSystemService(AlarmManager::class.java)
    val pending = PendingIntent.getBroadcast(
      context, 0, alarmIntent(context, id).putExtra(TRIGGER, trigger),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, trigger, pending)
  }

  fun cancel(context: Context, id: String) {
    if (id.startsWith("supplement-")) {
      SupplementAlarms.cancel(context, id)
      return
    }
    PendingIntent.getBroadcast(
      context, 0, alarmIntent(context, id),
      PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE,
    )?.let { pending ->
      context.getSystemService(AlarmManager::class.java).cancel(pending)
      pending.cancel()
    }
    context.getSystemService(NotificationManager::class.java).cancel(tag(id), NOTIFICATION_ID)
  }

  fun handle(context: Context, store: EncryptedStore, intent: Intent) {
    if (SupplementAlarms.handle(context, store, intent)) return
    if (intent.action != ALARM) {
      store.reminders().forEach { schedule(context, it) }
      return
    }
    val id = intent.data?.lastPathSegment ?: return
    val reminder = store.reminder(id) ?: return
    val trigger = triggerAt(reminder) ?: return
    val now = System.currentTimeMillis()
    if (trigger != intent.getLongExtra(TRIGGER, -1) || now < trigger) return
    val deadline = reminderCalendar(reminder.optString("date")) ?: return
    deadline.add(Calendar.DAY_OF_MONTH, 1)
    if (now >= deadline.timeInMillis) return
    show(context, reminder)
  }

  private fun show(context: Context, reminder: JSONObject) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
      context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
    ) return
    val manager = context.getSystemService(NotificationManager::class.java)
    if (!manager.areNotificationsEnabled()) return

    val sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(
        NotificationChannel(CHANNEL, "宝宝待办提醒", NotificationManager.IMPORTANCE_HIGH).apply {
          setSound(sound, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build())
        },
      )
    }
    val openApp = PendingIntent.getActivity(
      context, 0,
      Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP),
      PendingIntent.FLAG_IMMUTABLE,
    )
    val minute = reminder.optInt("minute", -1)
    val time = if (minute in 0 until 24 * 60) " %02d:%02d".format(Locale.ROOT, minute / 60, minute % 60) else ""
    val body = "到期时间 ${reminder.getString("date")}$time"
    val notification = NotificationCompat.Builder(context, CHANNEL)
      .setSmallIcon(android.R.drawable.ic_popup_reminder)
      .setContentTitle(reminder.getString("title"))
      .setContentText(body)
      .setCategory(NotificationCompat.CATEGORY_REMINDER)
      .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setSound(sound)
      .setContentIntent(openApp)
      .setAutoCancel(true)
      .build()
    manager.notify(tag(reminder.getString("id")), NOTIFICATION_ID, notification)
  }
}

class ReminderReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val pending = goAsync()
    localDataExecutor.execute {
      try {
        if (EncryptedStore.exists(context)) {
          val store = EncryptedStore(context)
          try {
            ReminderAlarms.handle(context, store, intent)
          } finally {
            store.close()
          }
        }
      } catch (error: Exception) {
        android.util.Log.w("GrowReminders", "Could not process reminder alarm", error)
      } catch (error: LinkageError) {
        android.util.Log.w("GrowReminders", "Could not open the local reminder store", error)
      } finally {
        pending.finish()
      }
    }
  }
}
