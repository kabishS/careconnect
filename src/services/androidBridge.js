export function isRunningInNativeAndroidApp() {
  return typeof window !== 'undefined' && Boolean(window.CareConnectAndroid);
}

export function notifyNativeAndroidUser(userId, phone, name) {
  if (!userId || !phone || typeof window === 'undefined') return;
  try {
    window.CareConnectAndroid?.onUserSignedIn?.(userId, phone, name || '');
  } catch {
    // Ignore outside native WebView
  }
}

export function setNativeAndroidSpeakerphone(enabled) {
  if (typeof window === 'undefined') return;
  try {
    window.CareConnectAndroid?.setSpeakerphoneOn?.(enabled);
  } catch {
    // Ignore outside native WebView
  }
}

export function triggerNativeAndroidFullScreenCall(reminder) {
  if (typeof window === 'undefined' || !window.CareConnectAndroid?.showIncomingCall) {
    return false;
  }
  try {
    const messagePreview =
      reminder.language === 'en'
        ? reminder.messageEn
        : reminder.messageTa || reminder.messageEn;
    window.CareConnectAndroid.showIncomingCall(
      JSON.stringify({
        reminderId: reminder.id,
        title: reminder.title,
        memberName: reminder.memberName,
        callerName: reminder.callerName || 'CareConnect',
        callerAvatarUrl: reminder.callerAvatarUrl || '',
        category: reminder.category,
        language: reminder.language,
        messagePreview,
      }),
    );
    return true;
  } catch {
    return false;
  }
}

export function canNativeAndroidUseFullScreenIntent() {
  if (typeof window === 'undefined' || !window.CareConnectAndroid?.canUseFullScreenIntent) {
    return false;
  }
  try {
    return window.CareConnectAndroid.canUseFullScreenIntent();
  } catch {
    return false;
  }
}

export function openNativeAndroidFullScreenSettings() {
  if (typeof window === 'undefined') return;
  try {
    window.CareConnectAndroid?.openFullScreenIntentSettings?.();
  } catch {
    // Ignore
  }
}

export function syncNativeAndroidReminders(userPhone, reminders) {
  if (typeof window === 'undefined' || !window.CareConnectAndroid?.syncReminders) return;
  try {
    const compact = reminders.map((r) => ({
      id: r.id,
      title: r.title,
      memberName: r.memberName,
      memberPhone: r.memberPhone,
      callerName: r.callerName || 'CareConnect',
      callerAvatarUrl: r.callerAvatarUrl || '',
      category: r.category,
      language: r.language,
      date: r.date,
      time: r.time,
      repeat: r.repeat,
      status: r.status,
      messagePreview: r.language === 'en' ? r.messageEn : r.messageTa || r.messageEn,
    }));
    window.CareConnectAndroid.syncReminders(userPhone || '', JSON.stringify(compact));
  } catch {
    // Ignore outside native WebView
  }
}

export function scheduleNativeAndroidTestCall(delaySeconds, userName) {
  if (typeof window === 'undefined' || !window.CareConnectAndroid?.scheduleTestLockscreenCall) {
    return false;
  }
  try {
    window.CareConnectAndroid.scheduleTestLockscreenCall(delaySeconds, userName || 'Family');
    return true;
  } catch {
    return false;
  }
}

export function getNativeAndroidLockscreenDiagnostics() {
  if (typeof window === 'undefined' || !window.CareConnectAndroid) {
    return {
      fullScreenAllowed: false,
      exactAlarmsAllowed: false,
      batteryUnrestricted: false,
    };
  }
  try {
    return {
      fullScreenAllowed: window.CareConnectAndroid.canUseFullScreenIntent?.() ?? true,
      exactAlarmsAllowed: window.CareConnectAndroid.canScheduleExactAlarms?.() ?? true,
      batteryUnrestricted: window.CareConnectAndroid.isIgnoringBatteryOptimizations?.() ?? false,
    };
  } catch {
    return {
      fullScreenAllowed: false,
      exactAlarmsAllowed: false,
      batteryUnrestricted: false,
    };
  }
}

export function openNativeAndroidExactAlarmSettings() {
  try {
    window.CareConnectAndroid?.openExactAlarmSettings?.();
  } catch {
    // Ignore
  }
}

export function requestNativeAndroidBatteryExemption() {
  try {
    window.CareConnectAndroid?.requestBatteryOptimizationExemption?.();
  } catch {
    // Ignore
  }
}
