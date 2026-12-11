package com.careconnect.app

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.Rect
import android.util.Base64
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.TimeZone
import java.util.concurrent.Executors

object CareConnectConfig {
    const val BASE_URL = "https://careconnect-7kun.onrender.com"
    private const val PREFS_NAME = "careconnect_native_prefs"
    private const val KEY_USER_ID = "user_id"
    private const val KEY_PHONE = "user_phone"
    private const val KEY_FCM_TOKEN = "fcm_token"

    private val ioExecutor = Executors.newCachedThreadPool()

    fun saveUser(context: Context, userId: String, phone: String) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_USER_ID, userId)
            .putString(KEY_PHONE, phone)
            .apply()
        syncFcmSubscription(context)
    }

    fun saveFcmToken(context: Context, token: String) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_FCM_TOKEN, token)
            .apply()
        syncFcmSubscription(context)
    }

    fun syncFcmSubscription(context: Context) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val userId = prefs.getString(KEY_USER_ID, "") ?: ""
        val phone = prefs.getString(KEY_PHONE, "") ?: ""
        val token = prefs.getString(KEY_FCM_TOKEN, "") ?: ""
        if (phone.isBlank() || token.isBlank()) return

        ioExecutor.execute {
            try {
                // Convert Java TimeZone rawOffset (+ms ahead of UTC) to JS getTimezoneOffset (-minutes)
                val tzOffsetMinutes = -(TimeZone.getDefault().rawOffset / 60000)
                val body = JSONObject().apply {
                    if (userId.isNotBlank()) put("userId", userId)
                    put("phone", phone)
                    put("fcmToken", token)
                    put("timezoneOffsetMinutes", tzOffsetMinutes)
                }
                postJson("$BASE_URL/api/push/subscribe", body.toString())
            } catch (_: Exception) {
            }
        }
    }

    fun sendDeclineAsync(reminderId: String) {
        if (reminderId.isBlank()) return
        ioExecutor.execute {
            try {
                val body = JSONObject().apply { put("reminderId", reminderId) }
                postJson("$BASE_URL/api/push/decline", body.toString())
            } catch (_: Exception) {
            }
        }
    }

    fun fetchAvatarAndReminderAsync(
        reminderId: String,
        initialAvatar: String,
        onLoaded: (Bitmap?) -> Unit,
    ) {
        ioExecutor.execute {
            var avatarSrc = initialAvatar
            if (avatarSrc.isBlank() && reminderId.isNotBlank()) {
                try {
                    val conn = URL("$BASE_URL/api/push/reminder?id=$reminderId").openConnection() as HttpURLConnection
                    conn.connectTimeout = 4000
                    conn.readTimeout = 4000
                    if (conn.responseCode in 200..299) {
                        val txt = conn.inputStream.bufferedReader().readText()
                        val json = JSONObject(txt).optJSONObject("reminder")
                        avatarSrc = json?.optString("callerAvatarUrl", "") ?: ""
                    }
                    conn.disconnect()
                } catch (_: Exception) {
                }
            }
            val bmp = decodeBitmap(avatarSrc)?.let { toCircularBitmap(it) }
            onLoaded(bmp)
        }
    }

    private fun decodeBitmap(src: String): Bitmap? {
        if (src.isBlank()) return null
        return try {
            if (src.startsWith("data:image", ignoreCase = true) && src.contains(",")) {
                val b64 = src.substringAfter(",")
                val bytes = Base64.decode(b64, Base64.DEFAULT)
                BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
            } else if (src.startsWith("http://") || src.startsWith("https://")) {
                val conn = URL(src).openConnection() as HttpURLConnection
                conn.connectTimeout = 4000
                conn.readTimeout = 4000
                val stream = conn.inputStream
                BitmapFactory.decodeStream(stream).also { conn.disconnect() }
            } else {
                null
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun toCircularBitmap(bitmap: Bitmap): Bitmap {
        val size = minOf(bitmap.width, bitmap.height)
        val output = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(output)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        val rect = Rect(0, 0, size, size)
        canvas.drawARGB(0, 0, 0, 0)
        canvas.drawCircle(size / 2f, size / 2f, size / 2f, paint)
        paint.xfermode = PorterDuffXfermode(PorterDuff.Mode.SRC_IN)
        val left = (bitmap.width - size) / 2
        val top = (bitmap.height - size) / 2
        canvas.drawBitmap(bitmap, Rect(left, top, left + size, top + size), rect, paint)
        return output
    }

    fun getUserPhone(context: Context): String {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getString(KEY_PHONE, "") ?: ""
    }

    fun pollPendingAndSyncReminders(context: Context) {
        val phone = getUserPhone(context)
        if (phone.isBlank()) return
        ioExecutor.execute {
            try {
                val url = "$BASE_URL/api/push/pending?phone=${java.net.URLEncoder.encode(phone, "UTF-8")}"
                val conn = URL(url).openConnection() as HttpURLConnection
                conn.connectTimeout = 5000
                conn.readTimeout = 5000
                if (conn.responseCode in 200..299) {
                    val txt = conn.inputStream.bufferedReader().readText()
                    val json = JSONObject(txt)
                    val remArr = json.optJSONArray("reminders")
                    if (remArr != null) {
                        ExactAlarmScheduler.syncReminders(context, phone, remArr.toString())
                    }
                    val pending = json.optJSONObject("pendingCall")
                    if (pending != null) {
                        val payload = IncomingCallPayload.fromJson(pending.toString())
                        IncomingCallForegroundService.start(context, payload)
                    }
                }
                conn.disconnect()
            } catch (_: Exception) {
            }
        }
    }

    private fun postJson(endpoint: String, jsonBody: String) {
        val conn = URL(endpoint).openConnection() as HttpURLConnection
        conn.requestMethod = "POST"
        conn.setRequestProperty("Content-Type", "application/json; charset=utf-8")
        conn.connectTimeout = 5000
        conn.readTimeout = 5000
        conn.doOutput = true
        conn.outputStream.use { it.write(jsonBody.toByteArray(Charsets.UTF_8)) }
        conn.responseCode
        conn.disconnect()
    }
}
