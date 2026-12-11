package com.careconnect.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class BootCompletedReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        ExactAlarmScheduler.rescheduleAll(context)
        CallSyncAlarmReceiver.scheduleNext(context)
    }
}
