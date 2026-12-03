package com.growwithyou.storage

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import com.growwithyou.MainActivity
import com.growwithyou.R

class FamilyInvitationService : Service() {
  override fun onBind(intent: Intent?) = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      getSystemService(NotificationManager::class.java).createNotificationChannel(
        NotificationChannel(CHANNEL, getString(R.string.family_invite_title), NotificationManager.IMPORTANCE_LOW),
      )
    }
    val openApp = PendingIntent.getActivity(
      this, 0, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP),
      PendingIntent.FLAG_IMMUTABLE,
    )
    startForeground(
      NOTIFICATION_ID,
      NotificationCompat.Builder(this, CHANNEL)
        .setSmallIcon(android.R.drawable.ic_menu_share)
        .setContentTitle(getString(R.string.family_invite_title))
        .setContentText(getString(R.string.family_invite_waiting))
        .setContentIntent(openApp)
        .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
        .setPriority(NotificationCompat.PRIORITY_LOW)
        .setOngoing(true)
        .build(),
    )
    return START_NOT_STICKY
  }

  private companion object {
    const val CHANNEL = "family_invitation"
    const val NOTIFICATION_ID = 39742
  }
}
