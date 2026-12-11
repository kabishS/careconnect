package com.careconnect.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import com.google.firebase.messaging.FirebaseMessaging

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions(),
    ) { _ ->
        // Runtime permissions handled; WebView auto-grants audio capture when needed
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        applyLockScreenFlagsIfAnswering(intent)
        CallNotificationManager.ensureChannel(this)
        requestRuntimePermissions()
        promptFullScreenLockPermissionIfNeeded()
        fetchFcmTokenIfAvailable()
        CallSyncAlarmReceiver.scheduleNext(applicationContext)

        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.cacheMode = WebSettings.LOAD_DEFAULT
            webViewClient = WebViewClient()
            webChromeClient = object : WebChromeClient() {
                override fun onPermissionRequest(request: PermissionRequest) {
                    runOnUiThread {
                        if (ContextCompat.checkSelfPermission(
                                this@MainActivity,
                                Manifest.permission.RECORD_AUDIO,
                            ) == PackageManager.PERMISSION_GRANTED
                        ) {
                            request.grant(request.resources)
                        } else {
                            requestRuntimePermissions()
                            request.grant(request.resources)
                        }
                    }
                }
            }
            addJavascriptInterface(AndroidBridge(), "CareConnectAndroid")
        }
        setContentView(webView)
        webView.loadUrl(buildTargetUrl(intent))
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        applyLockScreenFlagsIfAnswering(intent)
        val reminderId = intent.getStringExtra(EXTRA_OPEN_REMINDER_ID) ?: ""
        if (reminderId.isNotBlank()) {
            webView.loadUrl(buildTargetUrl(intent))
        }
    }

    private fun applyLockScreenFlagsIfAnswering(intent: Intent?) {
        val reminderId = intent?.getStringExtra(EXTRA_OPEN_REMINDER_ID) ?: ""
        if (reminderId.isNotBlank()) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                setShowWhenLocked(true)
                setTurnScreenOn(true)
            } else {
                @Suppress("DEPRECATION")
                window.addFlags(
                    WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                        WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON,
                )
            }
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
    }

    private fun promptFullScreenLockPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE &&
            !CallNotificationManager.canUseFullScreenIntent(this)
        ) {
            AlertDialog.Builder(this)
                .setTitle("Allow Lockscreen Calls")
                .setMessage(
                    "To show the WhatsApp-style CareConnect Call page over your locked screen, enable 'Full screen notifications' for CareConnect.",
                )
                .setPositiveButton("Allow Now") { _, _ ->
                    try {
                        val intent = Intent(
                            Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
                            Uri.parse("package:$packageName"),
                        )
                        startActivity(intent)
                    } catch (_: Exception) {
                    }
                }
                .setNegativeButton("Later", null)
                .show()
        }
    }

    private fun buildTargetUrl(intent: Intent?): String {
        val reminderId = intent?.getStringExtra(EXTRA_OPEN_REMINDER_ID) ?: ""
        val autoAccept = intent?.getBooleanExtra(EXTRA_AUTO_ACCEPT, false) == true
        return if (reminderId.isNotBlank()) {
            val suffix = if (autoAccept) "&autoAccept=1" else ""
            "${CareConnectConfig.BASE_URL}/?incoming=${Uri.encode(reminderId)}$suffix"
        } else {
            CareConnectConfig.BASE_URL
        }
    }

    private fun requestRuntimePermissions() {
        val needed = mutableListOf<String>()
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            needed.add(Manifest.permission.RECORD_AUDIO)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            needed.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        if (needed.isNotEmpty()) {
            permissionLauncher.launch(needed.toTypedArray())
        }
    }

    private fun fetchFcmTokenIfAvailable() {
        try {
            FirebaseMessaging.getInstance().token.addOnSuccessListener { token ->
                if (!token.isNullOrBlank()) {
                    CareConnectConfig.saveFcmToken(applicationContext, token)
                }
            }
        } catch (_: Exception) {
            // Firebase google-services.json not bundled yet
        }
    }

    inner class AndroidBridge {
        @JavascriptInterface
        fun onUserSignedIn(userId: String, phone: String, name: String) {
            CareConnectConfig.saveUser(applicationContext, userId, phone)
            CallSyncAlarmReceiver.scheduleNext(applicationContext)
            fetchFcmTokenIfAvailable()
        }

        @JavascriptInterface
        fun syncReminders(userPhone: String, remindersJson: String) {
            ExactAlarmScheduler.syncReminders(applicationContext, userPhone, remindersJson)
        }

        @JavascriptInterface
        fun scheduleTestLockscreenCall(delaySeconds: Int, userName: String) {
            ExactAlarmScheduler.scheduleOneOffTestCall(applicationContext, delaySeconds, userName)
        }

        @JavascriptInterface
        fun canScheduleExactAlarms(): Boolean {
            return ExactAlarmScheduler.canScheduleExactAlarms(applicationContext)
        }

        @JavascriptInterface
        fun openExactAlarmSettings() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                runOnUiThread {
                    try {
                        val intent = Intent(
                            Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                            Uri.parse("package:$packageName"),
                        )
                        startActivity(intent)
                    } catch (_: Exception) {
                    }
                }
            }
        }

        @JavascriptInterface
        fun isIgnoringBatteryOptimizations(): Boolean {
            val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
            return pm.isIgnoringBatteryOptimizations(packageName)
        }

        @JavascriptInterface
        @SuppressLint("BatteryLife")
        fun requestBatteryOptimizationExemption() {
            runOnUiThread {
                try {
                    val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
                    if (!pm.isIgnoringBatteryOptimizations(packageName)) {
                        val intent = Intent(
                            Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                            Uri.parse("package:$packageName"),
                        )
                        startActivity(intent)
                    }
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun setSpeakerphoneOn(enabled: Boolean) {
            runOnUiThread {
                try {
                    val am = getSystemService(Context.AUDIO_SERVICE) as AudioManager
                    am.mode = AudioManager.MODE_IN_COMMUNICATION
                    @Suppress("DEPRECATION")
                    am.isSpeakerphoneOn = enabled
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun showIncomingCall(payloadJson: String) {
            try {
                val payload = IncomingCallPayload.fromJson(payloadJson)
                IncomingCallForegroundService.start(applicationContext, payload)
            } catch (_: Exception) {
            }
        }

        @JavascriptInterface
        fun canUseFullScreenIntent(): Boolean {
            return CallNotificationManager.canUseFullScreenIntent(applicationContext)
        }

        @JavascriptInterface
        fun openFullScreenIntentSettings() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                runOnUiThread {
                    val intent = Intent(
                        Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
                        Uri.parse("package:$packageName"),
                    )
                    startActivity(intent)
                }
            }
        }
    }

    companion object {
        const val EXTRA_OPEN_REMINDER_ID = "open_reminder_id"
        const val EXTRA_AUTO_ACCEPT = "auto_accept"
    }
}
