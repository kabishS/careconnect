package com.careconnect.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.Person
import androidx.core.graphics.drawable.IconCompat

object CallNotificationManager {
    const val CHANNEL_ID = "careconnect_incoming_calls_v1"
    const val NOTIFICATION_ID = 7001

    fun ensureChannel(context: Context): NotificationManager {
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val existing = nm.getNotificationChannel(CHANNEL_ID)
            if (existing == null) {
                val channel = NotificationChannel(
                    CHANNEL_ID,
                    "Incoming CareConnect Voice Calls",
                    NotificationManager.IMPORTANCE_HIGH,
                ).apply {
                    description = "Full-screen WhatsApp-style incoming reminder calls"
                    lockscreenVisibility = Notification.VISIBILITY_PUBLIC
                    setBypassDnd(true)
                    // Ringtone is managed by IncomingCallForegroundService with USAGE_NOTIFICATION_RINGTONE
                    setSound(null, null)
                    enableVibration(true)
                }
                nm.createNotificationChannel(channel)
            }
        }
        return nm
    }

    fun buildIncomingCallNotification(
        context: Context,
        payload: IncomingCallPayload,
        avatarBitmap: Bitmap? = null,
    ): Notification {
        ensureChannel(context)

        val fullScreenIntent = payload.writeToIntent(Intent(context, IncomingCallActivity::class.java)).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_CLEAR_TOP or
                Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        val reqSeed = payload.reminderId.hashCode()
        val fullScreenPending = PendingIntent.getActivity(
            context,
            reqSeed,
            fullScreenIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val answerIntent = payload.writeToIntent(
            Intent(context, CallActionReceiver::class.java).apply {
                action = CallActionReceiver.ACTION_ANSWER
            },
        )
        val answerPending = PendingIntent.getBroadcast(
            context,
            reqSeed + 1,
            answerIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val declineIntent = payload.writeToIntent(
            Intent(context, CallActionReceiver::class.java).apply {
                action = CallActionReceiver.ACTION_DECLINE
            },
        )
        val declinePending = PendingIntent.getBroadcast(
            context,
            reqSeed + 2,
            declineIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val personBuilder = Person.Builder()
            .setName(payload.callerName)
            .setImportant(true)
        if (avatarBitmap != null) {
            personBuilder.setIcon(IconCompat.createWithBitmap(avatarBitmap))
        }

        return NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_careconnect_call)
            .setContentTitle("${payload.callerName} • CareConnect Call")
            .setContentText("${payload.title}: ${payload.messagePreview}")
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .setContentIntent(fullScreenPending)
            .setFullScreenIntent(fullScreenPending, true)
            .setStyle(
                NotificationCompat.CallStyle.forIncomingCall(
                    personBuilder.build(),
                    declinePending,
                    answerPending,
                ),
            )
            .build()
    }

    fun showOrUpdate(
        context: Context,
        payload: IncomingCallPayload,
        avatarBitmap: Bitmap? = null,
    ) {
        val nm = ensureChannel(context)
        val notification = buildIncomingCallNotification(context, payload, avatarBitmap)
        nm.notify(NOTIFICATION_ID, notification)
    }

    fun cancel(context: Context) {
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.cancel(NOTIFICATION_ID)
    }

    fun canUseFullScreenIntent(context: Context): Boolean {
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            nm.canUseFullScreenIntent()
        } else {
            true
        }
    }
}
