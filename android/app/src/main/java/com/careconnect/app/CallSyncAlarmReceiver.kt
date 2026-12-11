package com.careconnect.app

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build

/**
 * Lightweight background poller (every 45s while user is signed in)
 * so reminders & Ring Now calls reach locked Android phones even when
 * Firebase google-services.json is not bundled in the APK.
 */
class CallSyncAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        CareConnectConfig.pollPendingAndSyncReminders(context)
        scheduleNext(context)
    }

    companion object {
        private const val REQUEST_CODE = 88402

        fun scheduleNext(context: Context) {
            if (CareConnectConfig.getUserPhone(context).isBlank()) return
            val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val intent = Intent(context, CallSyncAlarmReceiver::class.java)
            val pending = PendingIntent.getBroadcast(
                context,
                REQUEST_CODE,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            val triggerAt = System.currentTimeMillis() + 45_000L
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pending)
                } else {
                    am.setExact(AlarmManager.RTC_WAKEUP, triggerAt, pending)
                }
            } catch (_: SecurityException) {
                am.set(AlarmManager.RTC_WAKEUP, triggerAt, pending)
            }
        }
    }
}
