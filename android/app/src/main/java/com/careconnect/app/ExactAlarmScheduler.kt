package com.careconnect.app

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar
import java.util.TimeZone

/**
 * Schedules exact wakeup alarms in IST (Asia/Kolkata) for CareConnect reminders
 * so the WhatsApp-style IncomingCallActivity opens over the locked screen
 * reliably even when Firebase FCM or internet connectivity is unavailable.
 */
object ExactAlarmScheduler {
    private const val PREFS_NAME = "careconnect_exact_alarms"
    private const val KEY_REMINDERS_JSON = "cached_reminders_json"
    private const val KEY_USER_PHONE = "cached_user_phone"
    private const val KEY_SCHEDULED_IDS = "scheduled_ids_csv"
    private val IST_TZ: TimeZone = TimeZone.getTimeZone("Asia/Kolkata")

    fun syncReminders(context: Context, userPhone: String, remindersJson: String) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_USER_PHONE, userPhone)
            .putString(KEY_REMINDERS_JSON, remindersJson)
            .apply()
        rescheduleAll(context)
    }

    fun rescheduleAll(context: Context) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val userPhone = prefs.getString(KEY_USER_PHONE, "") ?: ""
        val rawJson = prefs.getString(KEY_REMINDERS_JSON, "[]") ?: "[]"

        cancelAll(context)

        val nowMs = System.currentTimeMillis()
        val array = try {
            JSONArray(rawJson)
        } catch (_: Exception) {
            return
        }

        val scheduledIds = mutableListOf<String>()
        for (i in 0 until array.length()) {
            val obj = array.optJSONObject(i) ?: continue
            val id = obj.optString("id", "").trim()
            if (id.isBlank()) continue
            val status = obj.optString("status", "upcoming")
            if (status != "upcoming" && status != "missed") continue
            val memberPhone = obj.optString("memberPhone", "")
            if (userPhone.isNotBlank() && !phonesMatch(memberPhone, userPhone)) continue

            val triggerMs = computeNextTriggerIstMillis(obj, nowMs) ?: continue
            val payload = IncomingCallPayload(
                reminderId = id,
                title = obj.optString("title", "Voice Reminder"),
                memberName = obj.optString("memberName", "Family Member"),
                callerName = obj.optString("callerName", "CareConnect"),
                callerAvatarUrl = obj.optString("callerAvatarUrl", ""),
                category = obj.optString("category", "medicine"),
                language = obj.optString("language", "en"),
                messagePreview = obj.optString(
                    "messagePreview",
                    "Scheduled CareConnect voice reminder.",
                ),
            )
            scheduleExactAlarm(context, id.hashCode(), triggerMs, payload)
            scheduledIds.add(id)
        }

        prefs.edit().putString(KEY_SCHEDULED_IDS, scheduledIds.joinToString(",")).apply()
    }

    fun scheduleOneOffTestCall(context: Context, delaySeconds: Int, userName: String = "Family") {
        val clamped = delaySeconds.coerceIn(1, 300)
        val triggerMs = System.currentTimeMillis() + clamped * 1000L
        val payload = IncomingCallPayload(
            reminderId = "test-lockscreen-${System.currentTimeMillis()}",
            title = "Lockscreen Call Test",
            memberName = userName.ifBlank { "CareConnect User" },
            callerName = "CareConnect",
            callerAvatarUrl = "",
            category = "medicine",
            language = "en",
            messagePreview = "This is your CareConnect full-screen lockscreen call test.",
        )
        scheduleExactAlarm(context, 99001, triggerMs, payload)
    }

    fun canScheduleExactAlarms(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        return am.canScheduleExactAlarms()
    }

    private fun scheduleExactAlarm(
        context: Context,
        requestCode: Int,
        triggerAtMillis: Long,
        payload: IncomingCallPayload,
    ) {
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val intent = payload.writeToIntent(Intent(context, ExactCallAlarmReceiver::class.java))
        val pending = PendingIntent.getBroadcast(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val showIntent = Intent(context, MainActivity::class.java)
        val showPending = PendingIntent.getActivity(
            context,
            requestCode + 10000,
            showIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        try {
            // setAlarmClock has the highest wake priority on locked OEM Android phones
            am.setAlarmClock(AlarmManager.AlarmClockInfo(triggerAtMillis, showPending), pending)
        } catch (_: SecurityException) {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pending)
                } else {
                    am.setExact(AlarmManager.RTC_WAKEUP, triggerAtMillis, pending)
                }
            } catch (_: Exception) {
                am.set(AlarmManager.RTC_WAKEUP, triggerAtMillis, pending)
            }
        }
    }

    private fun cancelAll(context: Context) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_SCHEDULED_IDS, "") ?: ""
        if (raw.isBlank()) return
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        raw.split(",").filter { it.isNotBlank() }.forEach { id ->
            val intent = Intent(context, ExactCallAlarmReceiver::class.java)
            val pending = PendingIntent.getBroadcast(
                context,
                id.hashCode(),
                intent,
                PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE,
            )
            if (pending != null) {
                am.cancel(pending)
                pending.cancel()
            }
        }
    }

    private fun computeNextTriggerIstMillis(obj: JSONObject, nowMs: Long): Long? {
        val timeParts = obj.optString("time", "").split(":")
        val hour = timeParts.getOrNull(0)?.toIntOrNull() ?: return null
        val minute = timeParts.getOrNull(1)?.toIntOrNull() ?: return null
        val repeat = obj.optString("repeat", "once")
        val dateParts = obj.optString("date", "").split("-")

        val base = Calendar.getInstance(IST_TZ).apply {
            timeInMillis = nowMs
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }

        if (repeat == "once") {
            val y = dateParts.getOrNull(0)?.toIntOrNull() ?: return null
            val m = dateParts.getOrNull(1)?.toIntOrNull() ?: return null
            val d = dateParts.getOrNull(2)?.toIntOrNull() ?: return null
            val cal = Calendar.getInstance(IST_TZ).apply {
                set(y, m - 1, d, hour, minute, 0)
                set(Calendar.MILLISECOND, 0)
            }
            return if (cal.timeInMillis >= nowMs - 15_000L) {
                maxOf(cal.timeInMillis, nowMs + 500L)
            } else {
                null
            }
        }

        val anchorDayOfWeek = if (dateParts.size == 3) {
            val y = dateParts[0].toIntOrNull()
            val m = dateParts[1].toIntOrNull()
            val d = dateParts[2].toIntOrNull()
            if (y != null && m != null && d != null) {
                Calendar.getInstance(IST_TZ).apply {
                    set(y, m - 1, d, hour, minute, 0)
                }.get(Calendar.DAY_OF_WEEK)
            } else null
        } else null

        for (offset in 0..7) {
            val candidate = (base.clone() as Calendar).apply {
                add(Calendar.DAY_OF_YEAR, offset)
                set(Calendar.HOUR_OF_DAY, hour)
                set(Calendar.MINUTE, minute)
                set(Calendar.SECOND, 0)
                set(Calendar.MILLISECOND, 0)
            }
            if (candidate.timeInMillis <= nowMs + 1000L) continue
            val dow = candidate.get(Calendar.DAY_OF_WEEK)
            val valid = when (repeat) {
                "daily" -> true
                "weekdays" -> dow != Calendar.SATURDAY && dow != Calendar.SUNDAY
                "weekly" -> anchorDayOfWeek == null || dow == anchorDayOfWeek
                else -> false
            }
            if (valid) return candidate.timeInMillis
        }
        return null
    }

    private fun phonesMatch(a: String, b: String): Boolean {
        val da = a.filter { it.isDigit() }.let { if (it.length > 10) it.takeLast(10) else it }
        val db = b.filter { it.isDigit() }.let { if (it.length > 10) it.takeLast(10) else it }
        return da.isNotEmpty() && da == db
    }
}
