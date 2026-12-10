package com.careconnect.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class CallActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val payload = IncomingCallPayload.fromIntent(intent)
        IncomingCallForegroundService.stop(context)
        CallNotificationManager.cancel(context)

        when (intent.action) {
            ACTION_ANSWER -> {
                val mainIntent = Intent(context, MainActivity::class.java).apply {
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                        Intent.FLAG_ACTIVITY_CLEAR_TOP or
                        Intent.FLAG_ACTIVITY_SINGLE_TOP
                    putExtra(MainActivity.EXTRA_OPEN_REMINDER_ID, payload.reminderId)
                    putExtra(MainActivity.EXTRA_AUTO_ACCEPT, true)
                }
                context.startActivity(mainIntent)
            }
            ACTION_DECLINE -> {
                CareConnectConfig.sendDeclineAsync(payload.reminderId)
            }
        }
    }

    companion object {
        const val ACTION_ANSWER = "com.careconnect.app.ACTION_ANSWER_CALL"
        const val ACTION_DECLINE = "com.careconnect.app.ACTION_DECLINE_CALL"
    }
}
