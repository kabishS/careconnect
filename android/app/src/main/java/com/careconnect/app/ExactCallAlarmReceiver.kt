package com.careconnect.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.PowerManager

class ExactCallAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
        @Suppress("DEPRECATION")
        val wakeLock = pm.newWakeLock(
            PowerManager.FULL_WAKE_LOCK or
                PowerManager.ACQUIRE_CAUSES_WAKEUP or
                PowerManager.ON_AFTER_RELEASE,
            "CareConnect:ExactAlarmWakeLock",
        )
        try {
            wakeLock.acquire(15_000L)
        } catch (_: Exception) {
        }

        try {
            val payload = IncomingCallPayload.fromIntent(intent)
            IncomingCallForegroundService.start(context, payload)

            // Best-effort direct activity launch (fullScreenIntent handles restricted OS background launches)
            try {
                val callIntent = payload.writeToIntent(Intent(context, IncomingCallActivity::class.java)).apply {
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                        Intent.FLAG_ACTIVITY_CLEAR_TOP or
                        Intent.FLAG_ACTIVITY_SINGLE_TOP
                }
                context.startActivity(callIntent)
            } catch (_: Exception) {
            }

            // Queue the next day's/week's alarm if recurring
            ExactAlarmScheduler.rescheduleAll(context)
        } finally {
            try {
                if (wakeLock.isHeld) wakeLock.release()
            } catch (_: Exception) {
            }
        }
    }
}
