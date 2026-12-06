package com.growwithyou.storage

import android.app.KeyguardManager
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import com.growwithyou.MainActivity
import java.lang.ref.WeakReference

class SupplementRingingService : Service() {
  private val queued = linkedMapOf<String, SupplementAlert>()
  private val validating = mutableSetOf<SupplementAlert>()
  private var player: MediaPlayer? = null
  private var presented: SupplementAlert? = null
  private var opened: SupplementAlert? = null

  override fun onCreate() {
    super.onCreate()
    active = this
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val alert = SupplementAlarms.readAlert(intent)
    if (alert == null) {
      stopWhenIdle()
      return START_NOT_STICKY
    }
    if (queued[alert.id] == alert || !validating.add(alert)) return START_NOT_STICKY
    if (presented == null) {
      startForeground(STARTING_NOTIFICATION, SupplementAlarms.ringingNotification(this, alert, false))
    }
    localDataExecutor.execute {
      val valid = runCatching {
        val store = EncryptedStore(applicationContext)
        try {
          SupplementAlarms.isCurrentAlarm(applicationContext, store, alert)
        } finally {
          store.close()
        }
      }.getOrDefault(false)
      main.post {
        if (active !== this || !validating.remove(alert)) return@post
        if (valid) queued[alert.id] = alert
        present()
      }
    }
    return START_NOT_STICKY
  }

  private fun present() {
    val next = queued.values.firstOrNull()
    if (next == presented) {
      stopWhenIdle()
      return
    }
    val alreadyRinging = presented != null
    presented = next
    opened = null
    if (next == null) {
      player?.release()
      player = null
      stopWhenIdle()
      return
    }
    val manager = getSystemService(NotificationManager::class.java)
    val locked = screenLocked()
    if (!locked) showInForeground(next)
    val notification = SupplementAlarms.ringingNotification(this, next, locked)
    if (alreadyRinging) {
      manager.notify(SupplementAlarms.RINGING_NOTIFICATION, notification)
    } else {
      startForeground(SupplementAlarms.RINGING_NOTIFICATION, notification)
      manager.cancel(STARTING_NOTIFICATION)
    }
    if (player != null) return
    val sound = MediaPlayer()
    player = sound
    runCatching {
      sound.setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
      val tone = RingtoneManager.getActualDefaultRingtoneUri(this, RingtoneManager.TYPE_ALARM)
        ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
      sound.setDataSource(this, tone)
      sound.isLooping = true
      sound.setOnPreparedListener { if (player === it) it.start() }
      sound.prepareAsync()
    }.onFailure {
      sound.release()
      player = null
      android.util.Log.w("GrowSupplement", "Could not play the supplement alarm tone", it)
    }
  }

  private fun screenLocked() = !getSystemService(PowerManager::class.java).isInteractive ||
    getSystemService(KeyguardManager::class.java).isKeyguardLocked

  private fun showInForeground(alert: SupplementAlert) {
    if (opened == alert || screenLocked()) return
    val activity = foregroundActivity?.get()?.takeUnless { it.isFinishing || it.isDestroyed } ?: return
    opened = alert
    activity.startActivity(SupplementAlarms.ringingIntent(activity, alert))
  }

  private fun stopWhenIdle() {
    if (queued.isEmpty() && validating.isEmpty()) {
      stopForeground(STOP_FOREGROUND_REMOVE)
      stopSelf()
    }
  }

  private fun dismissAlarm(id: String, token: String?) {
    validating.removeAll { it.id == id && (token == null || token == it.token) }
    val alert = queued[id]
    if (alert != null && (token == null || token == alert.token)) {
      queued.remove(id)
      SupplementAlarmActivity.close(alert)
    }
    present()
  }

  override fun onDestroy() {
    if (active === this) active = null
    queued.values.forEach(SupplementAlarmActivity::close)
    player?.release()
    player = null
    super.onDestroy()
  }

  companion object {
    private const val STARTING_NOTIFICATION = 4
    private val main = Handler(Looper.getMainLooper())
    private var active: SupplementRingingService? = null
    private var foregroundActivity: WeakReference<MainActivity>? = null

    internal fun onMainActivityResumed(activity: MainActivity) {
      foregroundActivity = WeakReference(activity)
      val service = active ?: return
      service.presented?.let(service::showInForeground)
    }

    internal fun onMainActivityPaused(activity: MainActivity) {
      if (foregroundActivity?.get() === activity) foregroundActivity = null
    }

    internal fun dismiss(id: String, token: String? = null) {
      main.post { active?.dismissAlarm(id, token) }
    }

    internal fun isRinging(alert: SupplementAlert) = active?.queued?.get(alert.id) == alert

    internal fun onAlarmOpened(alert: SupplementAlert) {
      active?.takeIf { it.presented == alert }?.opened = alert
    }
  }
}
