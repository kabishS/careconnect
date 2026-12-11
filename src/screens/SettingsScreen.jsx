import React, { useEffect, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { BottomNav } from '../components/BottomNav';
import { LanguageSelector } from '../components/LanguageSelector';
import { useCareConnect } from '../context/CareConnectContext';
import { CATEGORY_META, GROQ_FEMALE_VOICES, RINGTONE_OPTIONS } from '../data/categories';
import { ringtoneService } from '../services/ringtoneService';
import { speechService } from '../services/speechService';
import { formatIstTimeWithSeconds } from '../utils/formatters';
import {
  getNativeAndroidLockscreenDiagnostics,
  isRunningInNativeAndroidApp,
  openNativeAndroidExactAlarmSettings,
  openNativeAndroidFullScreenSettings,
  requestNativeAndroidBatteryExemption,
  scheduleNativeAndroidTestCall,
  triggerNativeAndroidFullScreenCall,
} from '../services/androidBridge';
import {
  fetchPushDiagnosticStatus,
  isInsecureMobileHttp,
  isIosBrowserWithoutPwaInstall,
  isWebPushSupported,
  triggerRemoteCallPush,
} from '../services/pushClient';
import { validatePinFormat } from '../utils/security';

export const SettingsScreen = () => {
  const {
    user,
    reminders,
    settings,
    updateSettings,
    navigate,
    logout,
    pushReady,
    enableLockscreenNotifications,
  } = useCareConnect();
  const [notifPermission, setNotifPermission] = useState(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
  );
  const [pushStatusText, setPushStatusText] = useState(null);
  const [pushDiagnostics, setPushDiagnostics] = useState(null);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [voiceTestStatus, setVoiceTestStatus] = useState(null);
  const [groqTermsUrl, setGroqTermsUrl] = useState(null);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [pinSaveStatus, setPinSaveStatus] = useState(null);
  const [istClockText, setIstClockText] = useState(() => formatIstTimeWithSeconds());
  const [previewingRingtone, setPreviewingRingtone] = useState(null);
  const [femaleVoices, setFemaleVoices] = useState(() => speechService.getFemaleVoices());

  useEffect(() => {
    const t = window.setInterval(() => {
      setIstClockText(formatIstTimeWithSeconds());
    }, 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    const syncVoices = () => setFemaleVoices(speechService.getFemaleVoices());
    syncVoices();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.addEventListener?.('voiceschanged', syncVoices);
    }
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.removeEventListener?.('voiceschanged', syncVoices);
      }
      ringtoneService.stop();
      speechService.stop();
    };
  }, []);

  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  useEffect(() => {
    if (!user.phone) return;
    void fetchPushDiagnosticStatus(user.phone).then((d) => {
      if (d) setPushDiagnostics(d);
    });
  }, [user.phone, pushReady]);

  const handleRequestNotifications = async () => {
    setPushStatusText('Activating lockscreen push alerts...');
    const res = await enableLockscreenNotifications();
    if (typeof Notification !== 'undefined') {
      setNotifPermission(Notification.permission);
    }
    const diag = await fetchPushDiagnosticStatus(user.phone);
    if (diag) setPushDiagnostics(diag);

    if (res.ok) {
      setPushStatusText(
        'Lockscreen alerts enabled! You should see a confirmation notification on your phone now.',
      );
    } else {
      setPushStatusText(res.error || 'Could not enable push alerts.');
    }
  };

  const handleTestLockscreenPush = async (delaySeconds = 0) => {
    if (!user.phone) return;
    setPushStatusText(
      delaySeconds > 0
        ? `Scheduled in ${delaySeconds}s — lock your mobile screen now to test!`
        : 'Sending test lockscreen notification...',
    );
    const sample = reminders[0] || {
      id: 'test-lockscreen-call',
      memberName: user.name || 'Friend',
      memberPhone: user.phone,
      callerName: user.name || 'CareConnect',
      title: 'Test Lockscreen Reminder',
      messageEn: 'Tap Answer Call to test your CareConnect voice call.',
      messageTa: 'Tap Answer Call to test your CareConnect voice call.',
      category: 'medicine',
      date: '2026-12-10',
      time: '12:00',
      repeat: 'once',
      language: settings.defaultLanguage,
      status: 'upcoming',
    };
    if (delaySeconds > 0 && isRunningInNativeAndroidApp()) {
      scheduleNativeAndroidTestCall(delaySeconds, user.name);
    }
    const res = await triggerRemoteCallPush(user.phone, sample, true, delaySeconds);
    if (delaySeconds > 0 && res.scheduledInSeconds) {
      setPushStatusText(
        `Ring queued for ${res.scheduledInSeconds}s (${res.sent === 0 && res.reason === 'no_push_subscription' ? 'not registered' : 'lock your phone now'}).`,
      );
    } else {
      setPushStatusText(
        res.sent > 0
          ? 'Test notification sent! Check your lockscreen or notification shade.'
          : 'No registered phone token found. Tap Enable above first.',
      );
    }
  };

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const handlePreviewRingtone = (id) => {
    if (previewingRingtone === id) {
      ringtoneService.stop();
      setPreviewingRingtone(null);
      return;
    }
    setPreviewingRingtone(id);
    ringtoneService.preview(id, () => setPreviewingRingtone(null));
  };

  const nativeDiag = isRunningInNativeAndroidApp() ? getNativeAndroidLockscreenDiagnostics() : null;

  return (
    <div className="cc-app-shell cc-app-shell-padded">
      <header className="px-3 pt-4 pb-3 d-flex align-items-center justify-content-between gap-2">
        <h1 className="h3 fw-bold mb-0">Settings</h1>
        <span className="badge rounded-pill cc-badge-info cc-font-mono px-2 py-1" aria-label="Current Indian Standard Time">
          {istClockText}
        </span>
      </header>

      <main className="px-3 d-flex flex-column gap-3">
        {/* Profile Card */}
        <section className="cc-card p-3 d-flex align-items-center justify-content-between gap-2">
          <div className="d-flex align-items-center gap-3 min-w-0">
            <Avatar src={user.avatarUrl} name={user.name || 'CareConnect User'} size={56} />
            <div className="min-w-0">
              <h2 className="h6 fw-bold mb-0 text-truncate">{user.name || 'CareConnect Profile'}</h2>
              <p className="cc-font-mono small text-secondary mb-0">{user.phone || 'Not signed in'}</p>
              <span className="badge rounded-pill cc-badge-info text-capitalize mt-1">{user.role}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('login')}
            className="btn cc-btn-soft btn-sm px-3"
          >
            Edit
          </button>
        </section>

        {/* Install PWA Prompt */}
        {installPrompt && (
          <section className="cc-alert-info p-3 d-flex align-items-center justify-content-between gap-2">
            <div className="d-flex align-items-center gap-2">
              <span className="material-symbols-outlined" style={{ color: 'var(--cc-primary)', fontSize: '22px' }} aria-hidden="true">
                install_mobile
              </span>
              <div>
                <div className="fw-bold small">Install CareConnect App</div>
                <div className="small opacity-75">Add to home screen for instant call alerts</div>
              </div>
            </div>
            <button type="button" onClick={() => void handleInstallPwa()} className="btn cc-btn-primary btn-sm px-3">
              Install
            </button>
          </section>
        )}

        {/* Language Preferences */}
        <section aria-label="Language Preferences" className="d-flex flex-column gap-2">
          <h2 className="h5 fw-bold mb-0">Language Preferences</h2>
          <div className="cc-card p-3 d-flex flex-column gap-2">
            <div className="d-flex align-items-center gap-2">
              <span className="material-symbols-outlined" style={{ color: 'var(--cc-primary)', fontSize: '22px' }} aria-hidden="true">
                translate
              </span>
              <span className="fw-bold small">Default Voice Language</span>
            </div>
            <LanguageSelector
              compact
              value={settings.defaultLanguage}
              onChange={(lang) => void updateSettings({ defaultLanguage: lang })}
            />
          </div>
        </section>

        {/* Notification Permissions */}
        <section aria-label="Notification Permissions" className="d-flex flex-column gap-2">
          <h2 className="h5 fw-bold mb-0">Notification Permissions</h2>
          <div className="cc-card overflow-hidden">
            <label className="p-3 d-flex align-items-center justify-content-between gap-3 border-bottom mb-0" style={{ cursor: 'pointer' }}>
              <div>
                <div className="fw-bold small">Full-Screen Call Alerts</div>
                <div className="small text-secondary">Show WhatsApp-style incoming call screen</div>
              </div>
              <input
                type="checkbox"
                checked={settings.fullScreenCallAlerts}
                onChange={(e) => void updateSettings({ fullScreenCallAlerts: e.target.checked })}
                className="form-check-input m-0 flex-shrink-0"
                style={{ width: '22px', height: '22px' }}
              />
            </label>

            <label className="p-3 d-flex align-items-center justify-content-between gap-3 border-bottom mb-0" style={{ cursor: 'pointer' }}>
              <div>
                <div className="fw-bold small">Missed Reminder Alerts</div>
                <div className="small text-secondary">Notify caregiver if a call goes unanswered</div>
              </div>
              <input
                type="checkbox"
                checked={settings.missedReminderAlerts}
                onChange={(e) => void updateSettings({ missedReminderAlerts: e.target.checked })}
                className="form-check-input m-0 flex-shrink-0"
                style={{ width: '22px', height: '22px' }}
              />
            </label>

            {(notifPermission !== 'unsupported' || isIosBrowserWithoutPwaInstall()) && (
              <div className="p-3 d-flex flex-column gap-2">
                <div className="d-flex align-items-start justify-content-between gap-2">
                  <div>
                    <div className="fw-bold small">Lockscreen &amp; Background Alerts (Android PWA)</div>
                    <div className="small text-secondary">
                      {pushReady
                        ? `Active (${pushDiagnostics?.deviceCount || 1} device${(pushDiagnostics?.deviceCount || 1) > 1 ? 's' : ''}${pushDiagnostics?.fcmTokensLinked ? ' • FCM + Web Push' : ' • Web Push'})`
                        : isInsecureMobileHttp()
                          ? 'Open HTTPS link (not http:// IP) so Android allows lockscreen push'
                          : isIosBrowserWithoutPwaInstall()
                            ? 'iPhone: Add to Home Screen first to enable lockscreen alerts'
                            : notifPermission === 'denied'
                              ? 'Blocked in Chrome/Android settings — open site Permissions → Notifications → Allow'
                              : notifPermission === 'granted'
                                ? 'Notifications allowed — tap Enable to register this Android phone'
                                : `Permission: ${notifPermission}`}
                    </div>
                  </div>
                  {isWebPushSupported() && !pushReady && (
                    <button
                      type="button"
                      onClick={() => void handleRequestNotifications()}
                      className="btn cc-btn-soft btn-sm px-3 flex-shrink-0"
                    >
                      Enable
                    </button>
                  )}
                </div>

                {pushReady && (
                  <div className="d-flex gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => void handleTestLockscreenPush(0)}
                      className="btn cc-btn-soft btn-sm px-3"
                    >
                      Test Alert Now
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleTestLockscreenPush(5)}
                      className="btn cc-btn-primary btn-sm px-3"
                    >
                      Test in 5s (Lock Screen)
                    </button>
                  </div>
                )}

                {nativeDiag && (
                  <div className="cc-card-soft p-2 d-flex flex-column gap-2">
                    <div className="d-flex align-items-center justify-content-between gap-2">
                      <span className="small fw-bold">
                        Full-Screen Lockscreen Call UI:{' '}
                        {nativeDiag.fullScreenAllowed ? 'Allowed' : 'Permission Required'}
                      </span>
                      {!nativeDiag.fullScreenAllowed && (
                        <button type="button" onClick={openNativeAndroidFullScreenSettings} className="btn cc-btn-primary btn-sm py-0 px-2">
                          Grant
                        </button>
                      )}
                    </div>
                    <div className="d-flex align-items-center justify-content-between gap-2">
                      <span className="small fw-bold">
                        Exact Lockscreen Alarms:{' '}
                        {nativeDiag.exactAlarmsAllowed ? 'Ready' : 'Permission Required'}
                      </span>
                      {!nativeDiag.exactAlarmsAllowed && (
                        <button type="button" onClick={openNativeAndroidExactAlarmSettings} className="btn cc-btn-primary btn-sm py-0 px-2">
                          Enable
                        </button>
                      )}
                    </div>
                    <div className="d-flex align-items-center justify-content-between gap-2">
                      <span className="small fw-bold">
                        Background Battery Mode:{' '}
                        {nativeDiag.batteryUnrestricted ? 'Unrestricted' : 'Optimized (May Delay)'}
                      </span>
                      {!nativeDiag.batteryUnrestricted && (
                        <button type="button" onClick={requestNativeAndroidBatteryExemption} className="btn cc-btn-primary btn-sm py-0 px-2">
                          Allow
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (scheduleNativeAndroidTestCall(5, user.name)) {
                          setPushStatusText(
                            'Android exact alarm scheduled! Lock your phone screen now — call UI will wake your screen in 5s.',
                          );
                        } else {
                          const sample = reminders[0] || {
                            id: 'test-lockscreen-call',
                            memberId: '',
                            memberName: user.name || 'Friend',
                            memberPhone: user.phone,
                            callerName: user.name || 'CareConnect',
                            callerAvatarUrl: user.avatarUrl,
                            title: 'Test Lockscreen Reminder',
                            messageEn: 'Please take your scheduled medicine tablet with water.',
                            messageTa: 'Please take your scheduled medicine tablet with water.',
                            category: 'medicine',
                            date: '2026-12-10',
                            time: '12:00',
                            repeat: 'once',
                            language: settings.defaultLanguage,
                            status: 'upcoming',
                          };
                          window.setTimeout(() => {
                            triggerNativeAndroidFullScreenCall(sample);
                          }, 5000);
                          setPushStatusText(
                            'Lock your Android phone now — full-screen call screen will appear in 5s.',
                          );
                        }
                      }}
                      className="btn cc-btn-primary btn-sm"
                    >
                      Test Lockscreen Call UI in 5s
                    </button>
                  </div>
                )}

                {pushDiagnostics && !pushDiagnostics.supabaseTableReady && (
                  <p className="small mb-0" style={{ color: 'var(--cc-warning)' }}>
                    Database table missing: run <code className="cc-font-mono">supabase/schema.sql</code> in Supabase SQL Editor so phone tokens persist.
                  </p>
                )}

                {pushStatusText && (
                  <p className="small fw-bold mb-0" style={{ color: 'var(--cc-primary)' }}>
                    {pushStatusText}
                  </p>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Voice Settings */}
        <section aria-label="Voice Settings" className="d-flex flex-column gap-2">
          <h2 className="h5 fw-bold mb-0">Voice Settings</h2>
          <div className="cc-card p-3 d-flex flex-column gap-3">
            <div>
              <label htmlFor="cc-voice-sel" className="form-label small fw-bold mb-1">
                Voice Selection (Female Voice Only)
              </label>
              <select
                id="cc-voice-sel"
                value={settings.preferredVoice || 'auto-female'}
                onChange={(e) => void updateSettings({ preferredVoice: e.target.value })}
                className="form-select cc-form-control"
              >
                <option value="auto-female">Auto Female Voice (Groq Hannah + Local Care)</option>
                <optgroup label="Realistic AI Female Voices (Groq Free)">
                  {GROQ_FEMALE_VOICES.map((gv) => (
                    <option key={gv.id} value={gv.id}>
                      {gv.label}
                    </option>
                  ))}
                </optgroup>
                {femaleVoices.length > 0 && (
                  <optgroup label="Device / Browser Female Voices">
                    {femaleVoices.map((v) => (
                      <option key={v.name} value={v.name}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            <div>
              <label htmlFor="cc-speed-sel" className="form-label small fw-bold mb-1">
                Speaking Speed (Elderly Friendly)
              </label>
              <select
                id="cc-speed-sel"
                value={settings.speakingSpeed}
                onChange={(e) => void updateSettings({ speakingSpeed: e.target.value })}
                className="form-select cc-form-control"
              >
                <option value="calm">Calm &amp; Clear (0.85x)</option>
                <option value="normal">Normal (1.0x)</option>
              </select>
            </div>

            <label className="d-flex align-items-center justify-content-between gap-3 mb-0" style={{ cursor: 'pointer' }}>
              <div>
                <div className="fw-bold small">Use Loudspeaker by Default</div>
                <div className="small text-secondary">Off = Phone Earpiece mode (softer, private call audio)</div>
              </div>
              <input
                type="checkbox"
                checked={settings.autoSpeakerphone}
                onChange={(e) => void updateSettings({ autoSpeakerphone: e.target.checked })}
                className="form-check-input m-0 flex-shrink-0"
                style={{ width: '22px', height: '22px' }}
              />
            </label>

            <div className="d-flex align-items-center justify-content-between gap-2 pt-2 border-top">
              <div className="min-w-0">
                <div className="small text-secondary">
                  {voiceTestStatus || 'Test voice clarity in selected language'}
                </div>
                {groqTermsUrl && (
                  <a href={groqTermsUrl} target="_blank" rel="noreferrer" className="small fw-bold">
                    Open Groq Console &rarr; Accept Orpheus Terms
                  </a>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  void (async () => {
                    let needsTermsNotice = false;
                    const sampleLocalized = CATEGORY_META.medicine.buildMessageByLang(
                      settings.defaultLanguage,
                      (user.name || '').split(/\s+/)[0] || 'Friend',
                    );
                    const sampleEnglish =
                      'Hello! CareConnect realistic female voice reminder is ready for your family.';
                    const sampleText =
                      settings.defaultLanguage === 'en' ? sampleEnglish : sampleLocalized;
                    speechService.setPreferredVoice(settings.preferredVoice);
                    const res = await speechService.speakHumanVoice({
                      text: sampleText,
                      englishFallbackText: sampleEnglish,
                      language: settings.defaultLanguage,
                      speed: settings.speakingSpeed,
                      loudspeaker: settings.autoSpeakerphone,
                      onStart: () => setVoiceTestStatus('Playing female voice sample...'),
                      onEnd: () => {
                        if (!needsTermsNotice) setVoiceTestStatus(null);
                      },
                    });
                    if (!res.supported) {
                      setVoiceTestStatus('Speech synthesis is not supported in this browser.');
                    } else if (res.groqTermsUrl) {
                      needsTermsNotice = true;
                      setGroqTermsUrl(res.groqTermsUrl);
                      setVoiceTestStatus(
                        `Accept Groq Orpheus terms once to unlock realistic AI voice (fallback: ${res.voiceName || 'device voice'}).`,
                      );
                    } else {
                      setGroqTermsUrl(null);
                      setVoiceTestStatus(`Speaking via ${res.voiceName || 'female voice'}`);
                    }
                  })();
                }}
                className="btn cc-btn-soft btn-sm d-inline-flex align-items-center gap-1 px-3 flex-shrink-0"
              >
                <span className="material-symbols-outlined" style={{ fontSize: '16px' }} aria-hidden="true">
                  volume_up
                </span>
                <span>Test Voice</span>
              </button>
            </div>
          </div>
        </section>

        {/* Call Ringtone */}
        <section aria-label="Call Ringtone" className="d-flex flex-column gap-2">
          <h2 className="h5 fw-bold mb-0">Call Ringtone</h2>
          <div className="cc-card overflow-hidden">
            {RINGTONE_OPTIONS.map((tone, idx) => {
              const selected = (settings.ringtone || 'marimba') === tone.id;
              const playing = previewingRingtone === tone.id;
              return (
                <div
                  key={tone.id}
                  className={`p-3 d-flex align-items-center justify-content-between gap-2 ${
                    idx < RINGTONE_OPTIONS.length - 1 ? 'border-bottom' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => void updateSettings({ ringtone: tone.id })}
                    className="btn p-0 border-0 d-flex align-items-center gap-2 min-w-0 flex-grow-1 text-start"
                  >
                    <span
                      className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
                      style={{
                        width: '40px',
                        height: '40px',
                        backgroundColor: selected ? 'var(--cc-primary)' : 'var(--cc-surface-soft)',
                        color: selected ? '#fff' : 'var(--cc-ink-muted)',
                      }}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: '20px' }} aria-hidden="true">
                        {selected ? 'check' : tone.icon}
                      </span>
                    </span>
                    <div className="min-w-0">
                      <div className="fw-bold small text-truncate">{tone.label}</div>
                      <div className="small text-secondary text-truncate">{tone.description}</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handlePreviewRingtone(tone.id)}
                    aria-label={playing ? `Stop ${tone.label}` : `Preview ${tone.label}`}
                    className={`btn btn-sm d-inline-flex align-items-center gap-1 flex-shrink-0 ${
                      playing ? 'cc-btn-primary' : 'cc-btn-soft'
                    }`}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '18px' }} aria-hidden="true">
                      {playing ? 'stop' : 'play_arrow'}
                    </span>
                    <span>{playing ? 'Stop' : 'Play'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Family Security PIN */}
        <section aria-label="Account Security" className="d-flex flex-column gap-2">
          <h2 className="h5 fw-bold mb-0">Family Security PIN</h2>
          <div className="cc-card p-3 d-flex flex-column gap-2">
            <p className="small text-secondary mb-0">
              Enter your current 4-digit PIN to change it for {user.phone || 'your phone'}.
            </p>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={currentPin}
              onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="Current 4-digit PIN (if set)"
              className="form-control cc-form-control cc-font-mono"
              style={{ letterSpacing: '0.25em' }}
            />
            <div className="d-flex align-items-center gap-2">
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="New 4-digit PIN"
                className="form-control cc-form-control cc-font-mono flex-grow-1"
                style={{ letterSpacing: '0.25em' }}
              />
              <button
                type="button"
                onClick={() => {
                  if (!validatePinFormat(newPin)) {
                    setPinSaveStatus('Enter exactly 4 numbers (0-9) for new PIN.');
                    return;
                  }
                  void fetch('/api/auth/set-pin', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      phone: user.phone,
                      pin: newPin,
                      ...(validatePinFormat(currentPin)
                        ? { currentPin }
                        : { signedInOverride: false }),
                    }),
                  })
                    .then(async (res) => {
                      const data = await res.json().catch(() => ({}));
                      if (res.ok && data.ok) {
                        setCurrentPin('');
                        setNewPin('');
                        setPinSaveStatus('4-digit Family PIN updated securely.');
                      } else {
                        setPinSaveStatus(data.error || 'Enter your current 4-digit PIN first.');
                      }
                    })
                    .catch(() => setPinSaveStatus('Network error while saving PIN.'));
                }}
                className="btn cc-btn-primary px-3 flex-shrink-0"
                style={{ minHeight: '46px' }}
              >
                Save PIN
              </button>
            </div>
            {pinSaveStatus && (
              <p className="small fw-bold mb-0" style={{ color: 'var(--cc-primary)' }}>
                {pinSaveStatus}
              </p>
            )}
          </div>
        </section>

        {/* Android APK Download */}
        {!isRunningInNativeAndroidApp() && (
          <section aria-label="Android APK" className="d-flex flex-column gap-2">
            <h2 className="h5 fw-bold mb-0">CareConnect Android App (APK)</h2>
            <div className="cc-card p-3 d-flex align-items-center justify-content-between gap-2">
              <div className="min-w-0">
                <div className="fw-bold small">Install CareConnect Android App</div>
                <div className="small text-secondary">
                  Tap Install App to download &amp; install the APK for WhatsApp-style lockscreen calls.
                </div>
              </div>
              <a
                href="https://github.com/kabishS/careconnect/releases/latest/download/CareConnect.apk"
                download="CareConnect.apk"
                className="btn cc-btn-primary btn-sm px-3 d-inline-flex align-items-center gap-1 flex-shrink-0"
                style={{ minHeight: '40px' }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '18px' }} aria-hidden="true">
                  download
                </span>
                <span>Install App</span>
              </a>
            </div>
          </section>
        )}

        {/* Logout */}
        <section className="pt-1">
          <button
            type="button"
            onClick={() => setShowLogoutConfirm(true)}
            className="btn cc-btn-danger w-100 d-flex align-items-center justify-content-center gap-2 shadow-sm"
            style={{ minHeight: '54px' }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
              logout
            </span>
            <span>Log Out</span>
          </button>
          <p className="mt-2 text-center cc-font-mono small text-secondary mb-0">v.0.08</p>
        </section>
      </main>

      <BottomNav current="settings" />

      {showLogoutConfirm && (
        <div role="dialog" aria-modal="true" aria-labelledby="logout-confirm-title" className="cc-modal-backdrop cc-modal-center">
          <div className="cc-modal-sheet d-flex flex-column gap-3" style={{ maxWidth: '340px' }}>
            <div className="d-flex align-items-center gap-2">
              <div
                className="rounded-circle d-flex align-items-center justify-content-center cc-badge-danger flex-shrink-0"
                style={{ width: '40px', height: '40px' }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
                  logout
                </span>
              </div>
              <div>
                <h2 id="logout-confirm-title" className="h6 fw-bold mb-0">Confirm Logout</h2>
                <p className="small text-secondary mb-0">
                  Are you sure you want to log out{user.name ? ` of ${user.name}` : ''}?
                </p>
              </div>
            </div>

            <div className="row g-2">
              <div className="col-6">
                <button
                  type="button"
                  onClick={() => setShowLogoutConfirm(false)}
                  className="btn btn-light w-100 fw-bold"
                  style={{ minHeight: '46px' }}
                >
                  Cancel
                </button>
              </div>
              <div className="col-6">
                <button
                  type="button"
                  onClick={() => {
                    setShowLogoutConfirm(false);
                    logout();
                  }}
                  className="btn cc-btn-danger w-100"
                  style={{ minHeight: '46px' }}
                >
                  Yes, Log Out
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
