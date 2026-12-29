package com.tungdu.pi

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.IBinder
import android.os.PowerManager

/** Keeps the app, and so the page's microphone and timers, alive while the phone is locked. */
class VoiceService : Service() {
    private var lock: PowerManager.WakeLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(NotificationChannel(CHANNEL, "Pi running", NotificationManager.IMPORTANCE_LOW))
        fun open(action: String?, code: Int) = PendingIntent.getActivity(
            this, code,
            Intent(this, MainActivity::class.java).setAction(action).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val notification = Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_pi)
            .setContentTitle("Pi Roam")
            .setContentText("Keeps voice mode hearing while the phone is locked")
            .setOngoing(true)
            .setContentIntent(open(null, 0))
            .addAction(Notification.Action.Builder(null, "Address", open(MainActivity.ACTION_ADDRESS, 1)).build())
            .addAction(Notification.Action.Builder(null, "Quit", open(MainActivity.ACTION_QUIT, 2)).build())
            .build()
        startForeground(1, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)
        if (lock == null) {
            lock = getSystemService(PowerManager::class.java)
                .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "pi:voice")
                .apply { acquire() }
        }
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        lock?.release()
        lock = null
        super.onDestroy()
    }

    companion object {
        private const val CHANNEL = "running"
    }
}
