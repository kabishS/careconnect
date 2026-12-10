package com.careconnect.app

import android.animation.ObjectAnimator
import android.animation.PropertyValuesHolder
import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.WindowManager
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity

class IncomingCallActivity : AppCompatActivity() {

    private var haloAnimator: ObjectAnimator? = null
    private lateinit var payload: IncomingCallPayload

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Show directly over the Android lock screen and turn the display on like WhatsApp
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        } else {
            @Suppress("DEPRECATION")
            window.addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON or
                    WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON,
            )
        }
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        setContentView(R.layout.activity_incoming_call)
        payload = IncomingCallPayload.fromIntent(intent)
        bindViews()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        payload = IncomingCallPayload.fromIntent(intent)
        bindViews()
    }

    private fun bindViews() {
        val tvCallerName = findViewById<TextView>(R.id.tvCallerName)
        val tvSubtitle = findViewById<TextView>(R.id.tvReminderSubtitle)
        val tvPreview = findViewById<TextView>(R.id.tvMessagePreview)
        val tvInitials = findViewById<TextView>(R.id.tvCallerInitials)
        val ivAvatar = findViewById<ImageView>(R.id.ivCallerAvatar)
        val viewHalo = findViewById<View>(R.id.viewHaloOuter)
        val btnAccept = findViewById<ImageButton>(R.id.btnAccept)
        val btnDecline = findViewById<ImageButton>(R.id.btnDecline)

        tvCallerName.text = payload.callerName.ifBlank { "CareConnect" }
        tvSubtitle.text = "For ${payload.memberName} • ${payload.title}"
        tvPreview.text = payload.messagePreview

        val initial = payload.callerName.trim().firstOrNull()?.uppercaseChar()?.toString() ?: "C"
        tvInitials.text = initial
        tvInitials.visibility = View.VISIBLE
        ivAvatar.visibility = View.GONE

        CareConnectConfig.fetchAvatarAndReminderAsync(payload.reminderId, payload.callerAvatarUrl) { bmp ->
            if (bmp != null && !isFinishing) {
                runOnUiThread {
                    ivAvatar.setImageBitmap(bmp)
                    ivAvatar.visibility = View.VISIBLE
                    tvInitials.visibility = View.GONE
                }
            }
        }

        haloAnimator?.cancel()
        haloAnimator = ObjectAnimator.ofPropertyValuesHolder(
            viewHalo,
            PropertyValuesHolder.ofFloat(View.SCALE_X, 1.0f, 1.18f),
            PropertyValuesHolder.ofFloat(View.SCALE_Y, 1.0f, 1.18f),
            PropertyValuesHolder.ofFloat(View.ALPHA, 0.9f, 0.35f),
        ).apply {
            duration = 950L
            repeatCount = ObjectAnimator.INFINITE
            repeatMode = ObjectAnimator.REVERSE
            start()
        }

        btnAccept.setOnClickListener { acceptCall() }
        btnDecline.setOnClickListener { declineCall() }
    }

    private fun acceptCall() {
        IncomingCallForegroundService.stop(this)
        CallNotificationManager.cancel(this)

        // Route hardware voice audio to earpiece speaker by default when answering
        try {
            val am = getSystemService(Context.AUDIO_SERVICE) as AudioManager
            am.mode = AudioManager.MODE_IN_COMMUNICATION
            @Suppress("DEPRECATION")
            am.isSpeakerphoneOn = false
        } catch (_: Exception) {
        }

        val launchMain = {
            val intent = Intent(this, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_CLEAR_TOP or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP
                putExtra(MainActivity.EXTRA_OPEN_REMINDER_ID, payload.reminderId)
                putExtra(MainActivity.EXTRA_AUTO_ACCEPT, true)
            }
            startActivity(intent)
            finish()
        }

        val km = getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && km.isKeyguardLocked) {
            km.requestDismissKeyguard(
                this,
                object : KeyguardManager.KeyguardDismissCallback() {
                    override fun onDismissSucceeded() = launchMain()
                    override fun onDismissError() = launchMain()
                    override fun onDismissCancelled() = launchMain()
                },
            )
        } else {
            launchMain()
        }
    }

    private fun declineCall() {
        IncomingCallForegroundService.stop(this)
        CallNotificationManager.cancel(this)
        CareConnectConfig.sendDeclineAsync(payload.reminderId)
        finish()
    }

    override fun onDestroy() {
        haloAnimator?.cancel()
        super.onDestroy()
    }
}
