# CareConnect Native Android Wrapper (WhatsApp-Style Lockscreen Calls)

Why this native Android app exists alongside the CareConnect PWA:
Android Chrome does **not** allow web PWAs to launch a full-screen activity directly over the lock screen (`setFullScreenIntent`, `showWhenLocked`, `turnScreenOn`) or toggle `AudioManager.isSpeakerphoneOn()`. This native Kotlin app wraps your existing CareConnect web app (`https://careconnect-7kun.onrender.com/`) and adds full WhatsApp-style lockscreen incoming call UI.

## What Is Included
- `IncomingCallActivity.kt` + `activity_incoming_call.xml`: Full-screen incoming call screen shown over locked Android screens (`showWhenLocked`, `turnScreenOn`, pulsing caller avatar/initials, Accept & Decline buttons).
- `CallNotificationManager.kt`: High-importance `NotificationChannel` (`IMPORTANCE_HIGH`, `VISIBILITY_PUBLIC`, bypass DND) with `NotificationCompat.CallStyle.forIncomingCall` and `setFullScreenIntent(...)` + Android 14+ `canUseFullScreenIntent()` check.
- `IncomingCallForegroundService.kt`: `FOREGROUND_SERVICE_TYPE_PHONE_CALL` foreground service playing looping ringtone (`USAGE_NOTIFICATION_RINGTONE`) and vibration.
- `CareConnectMessagingService.kt`: Receives high-priority FCM data messages when the app is closed and wakes the lock screen.
- `MainActivity.kt`: Hosts `https://careconnect-7kun.onrender.com/` in WebView with auto-granted microphone capture (`RECORD_AUDIO`), `CareConnectAndroid` JS bridge for hardware earpiece/speaker routing (`AudioManager.MODE_IN_COMMUNICATION`), and instant deep-link launch (`/?incoming=<id>&autoAccept=1`) when **Accept** is tapped.

## How to Build the APK
1. Open the `android/` folder in **Android Studio** (or build with Gradle + Android SDK 35).
2. Add your Firebase Android `google-services.json` inside `android/app/` (for package `com.careconnect.app`), and set `FIREBASE_SERVICE_ACCOUNT_JSON` in Render Environment Variables so the existing CareConnect backend scheduler sends high-priority FCM pushes when closed.
3. Run **Build → Build Bundle(s) / APK(s) → Build APK(s)** and install on your Android phone.
4. On Android 14+, grant **Notifications**, **Microphone**, and **Full-Screen Intents** (*Settings → CareConnect → Grant* if prompted).
