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
  canNativeAndroidUseFullScreenIntent,
  isRunningInNativeAndroidApp,
  openNativeAndroidFullScreenSettings,
  triggerNativeAndroidFullScreenCall,
} from '../services/androidBridge';
import {
  fetchPushDiagnosticStatus,
  isInsecureMobileHttp,
  isIosBrowserWithoutPwaInstall,
  isWebPushSupported,
  PushDiagnosticStatus,
  triggerRemoteCallPush,
} from '../services/pushClient';
import { RingtoneId } from '../types';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const SettingsScreen: React.FC = () => {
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
  const [notifPermission, setNotifPermission] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
  );
  const [pushStatusText, setPushStatusText] = useState<string | null>(null);
  const [pushDiagnostics, setPushDiagnostics] = useState<PushDiagnosticStatus | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [voiceTestStatus, setVoiceTestStatus] = useState<string | null>(null);
  const [groqTermsUrl, setGroqTermsUrl] = useState<string | null>(null);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [istClockText, setIstClockText] = useState(() => formatIstTimeWithSeconds());
  const [previewingRingtone, setPreviewingRingtone] = useState<RingtoneId | null>(null);
  const [femaleVoices, setFemaleVoices] = useState<SpeechSynthesisVoice[]>(() =>
    speechService.getFemaleVoices(),
  );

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
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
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
      category: 'medicine' as const,
      date: '2026-12-10',
      time: '12:00',
      repeat: 'once' as const,
      language: settings.defaultLanguage,
      status: 'upcoming' as const,
    };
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

  const handlePreviewRingtone = (id: RingtoneId) => {
    if (previewingRingtone === id) {
      ringtoneService.stop();
      setPreviewingRingtone(null);
      return;
    }
    setPreviewingRingtone(id);
    ringtoneService.preview(id, () => setPreviewingRingtone(null));
  };

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface font-body">
      <div className="min-h-screen w-full max-w-[390px] mx-auto flex flex-col pb-24">
        {/* Header */}
        <header className="px-page-margin pt-gutter-lg pb-gutter-md flex items-center justify-between gap-gutter-sm">
          <h1 className="font-headline text-headline-lg-mobile text-light-on-surface">Settings</h1>
          <span
            className="px-gutter-sm py-1 rounded-full bg-light-secondary-container text-light-primary font-mono text-label-sm tabular-nums shrink-0"
            aria-label="Current Indian Standard Time"
          >
            {istClockText}
          </span>
        </header>

        <main className="px-page-margin flex flex-col gap-gutter-lg">
          {/* Profile Management Block */}
          <section aria-label="Profile Management">
            <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-gutter-md flex items-center justify-between gap-gutter-md">
              <div className="flex items-center gap-gutter-md min-w-0">
                <Avatar
                  src={user.avatarUrl}
                  name={user.name || 'CareConnect'}
                  className="w-16 h-16 rounded-full"
                />
                <div className="flex flex-col gap-gutter-xs min-w-0">
                  <h2 className="font-title text-title-lg text-light-on-surface truncate">
                    {user.name || 'Guest'}
                  </h2>
                  <p className="font-mono text-mono-md text-light-on-surface-variant tabular-nums">
                    {user.phone || 'Not signed in'}
                  </p>
                  <span className="font-label text-label-sm text-light-primary capitalize">
                    Primary {user.role}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('login')}
                className="min-h-[44px] px-gutter-sm rounded-DEFAULT bg-light-surface-container-low text-light-primary font-label text-label-md flex items-center justify-center shrink-0 hover:bg-light-secondary-container"
              >
                Edit
              </button>
            </div>
          </section>

          {/* Install PWA Banner if available */}
          {installPrompt && (
            <section aria-label="Install App">
              <button
                type="button"
                onClick={handleInstallPwa}
                className="w-full min-h-14 rounded-lg bg-light-secondary-container text-light-on-secondary-container border border-light-primary/30 p-gutter-md flex items-center justify-between gap-gutter-md"
              >
                <div className="flex items-center gap-gutter-sm text-left">
                  <span
                    className="material-symbols-outlined text-light-primary text-[24px]"
                    aria-hidden="true"
                  >
                    install_mobile
                  </span>
                  <div>
                    <p className="font-title text-title-md">Install CareConnect App</p>
                    <p className="font-body text-body-md text-light-on-secondary-container/80">
                      Add to home screen for instant call alerts
                    </p>
                  </div>
                </div>
                <span className="font-label text-label-md text-light-primary">Install</span>
              </button>
            </section>
          )}

          {/* Language Preferences */}
          <section aria-label="Language Preferences" className="flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Language Preferences
            </h2>
            <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-gutter-md flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-gutter-sm">
                  <span
                    className="material-symbols-outlined text-light-primary text-[22px]"
                    aria-hidden="true"
                  >
                    translate
                  </span>
                  <span className="font-title text-title-md text-light-on-surface">
                    Default Voice Language
                  </span>
                </div>
              </div>
              <LanguageSelector
                compact
                value={settings.defaultLanguage}
                onChange={(lang) => void updateSettings({ defaultLanguage: lang })}
              />
            </div>
          </section>

          {/* Notification Permissions */}
          <section aria-label="Notification Permissions" className="flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Notification Permissions
            </h2>
            <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm divide-y divide-light-outline-variant/40">
              <label className="p-gutter-md flex items-center justify-between gap-gutter-md cursor-pointer">
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-title text-title-md text-light-on-surface">
                    Full-Screen Call Alerts
                  </span>
                  <span className="font-body text-body-md text-light-on-surface-variant">
                    Show WhatsApp-style incoming call screen
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={settings.fullScreenCallAlerts}
                  onChange={(e) =>
                    void updateSettings({ fullScreenCallAlerts: e.target.checked })
                  }
                  className="w-6 h-6 rounded-sm text-light-primary border-light-outline focus:ring-light-primary"
                />
              </label>

              <label className="p-gutter-md flex items-center justify-between gap-gutter-md cursor-pointer">
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-title text-title-md text-light-on-surface">
                    Missed Reminder Alerts
                  </span>
                  <span className="font-body text-body-md text-light-on-surface-variant">
                    Notify caregiver if a call goes unanswered
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={settings.missedReminderAlerts}
                  onChange={(e) =>
                    void updateSettings({ missedReminderAlerts: e.target.checked })
                  }
                  className="w-6 h-6 rounded-sm text-light-primary border-light-outline focus:ring-light-primary"
                />
              </label>

              {(notifPermission !== 'unsupported' || isIosBrowserWithoutPwaInstall()) && (
                <div className="p-gutter-md flex flex-col gap-gutter-sm">
                  <div className="flex items-start justify-between gap-gutter-md">
                    <div className="flex flex-col gap-gutter-xs">
                      <span className="font-title text-title-md text-light-on-surface">
                        Lockscreen &amp; Background Alerts (Android PWA)
                      </span>
                      <span className="font-body text-body-md text-light-on-surface-variant">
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
                      </span>
                    </div>
                    {isWebPushSupported() && !pushReady && (
                      <button
                        type="button"
                        onClick={() => void handleRequestNotifications()}
                        className="min-h-10 px-gutter-md rounded-DEFAULT bg-light-secondary-container text-light-primary font-label text-label-sm shrink-0"
                      >
                        Enable
                      </button>
                    )}
                  </div>

                  {pushReady && (
                    <div className="flex items-center gap-gutter-sm flex-wrap">
                      <button
                        type="button"
                        onClick={() => void handleTestLockscreenPush(0)}
                        className="min-h-10 px-gutter-md rounded-DEFAULT bg-light-secondary-container text-light-primary font-label text-label-sm"
                      >
                        Test Alert Now
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleTestLockscreenPush(5)}
                        className="min-h-10 px-gutter-md rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-label-sm"
                      >
                        Test in 5s (Lock Screen)
                      </button>
                    </div>
                  )}

                  {isRunningInNativeAndroidApp() && (
                    <div className="rounded-md bg-light-secondary-container/60 p-gutter-sm flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-label text-label-sm text-light-on-surface">
                          Native Android Full-Screen Lock Call:{' '}
                          {canNativeAndroidUseFullScreenIntent() ? 'Allowed' : 'Permission Required'}
                        </span>
                        {!canNativeAndroidUseFullScreenIntent() && (
                          <button
                            type="button"
                            onClick={openNativeAndroidFullScreenSettings}
                            className="px-2 py-1 rounded bg-light-primary text-light-on-primary font-label text-label-sm"
                          >
                            Grant
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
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
                            category: 'medicine' as const,
                            date: '2026-12-10',
                            time: '12:00',
                            repeat: 'once' as const,
                            language: settings.defaultLanguage,
                            status: 'upcoming' as const,
                          };
                          window.setTimeout(() => {
                            triggerNativeAndroidFullScreenCall(sample);
                          }, 5000);
                          setPushStatusText('Lock your Android phone now — full-screen call screen will appear in 5s.');
                        }}
                        className="min-h-10 px-gutter-md rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-label-sm"
                      >
                        Test Native Full-Screen Call in 5s
                      </button>
                    </div>
                  )}

                  {pushDiagnostics && !pushDiagnostics.supabaseTableReady && (
                    <p className="font-body text-label-sm text-warning">
                      Database table missing: run <code className="font-mono">supabase/migration_push.sql</code> in Supabase SQL Editor so phone tokens persist.
                    </p>
                  )}

                  {pushStatusText && (
                    <p className="font-body text-label-sm text-light-primary">{pushStatusText}</p>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Voice Settings */}
          <section aria-label="Voice Settings" className="flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-headline-sm text-light-on-surface">Voice Settings</h2>
            <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-gutter-md flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">
                  Voice Selection (Female Voice Only)
                </span>
                <select
                  value={settings.preferredVoice || 'auto-female'}
                  onChange={(e) => void updateSettings({ preferredVoice: e.target.value })}
                  className="w-full min-h-12 px-gutter-md rounded-md bg-light-surface border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-light-primary focus:outline-none"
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
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">
                  Speaking Speed (Elderly Friendly)
                </span>
                <select
                  value={settings.speakingSpeed}
                  onChange={(e) =>
                    void updateSettings({ speakingSpeed: e.target.value as 'calm' | 'normal' })
                  }
                  className="w-full min-h-12 px-gutter-md rounded-md bg-light-surface border border-light-outline-variant text-light-on-surface font-body text-body-lg focus:border-light-primary focus:outline-none"
                >
                  <option value="calm">Calm &amp; Clear (0.85x)</option>
                  <option value="normal">Normal (1.0x)</option>
                </select>
              </label>

              <label className="flex items-center justify-between gap-gutter-md cursor-pointer">
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-title text-title-md text-light-on-surface">
                    Use Loudspeaker by Default
                  </span>
                  <span className="font-body text-body-md text-light-on-surface-variant">
                    Off = Phone Earpiece mode (softer, private call audio)
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={settings.autoSpeakerphone}
                  onChange={(e) => void updateSettings({ autoSpeakerphone: e.target.checked })}
                  className="w-6 h-6 rounded-sm text-light-primary border-light-outline focus:ring-light-primary"
                />
              </label>

              <div className="flex items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant/40">
                <div className="flex flex-col gap-1 min-w-0">
                  <span className="font-body text-body-md text-light-on-surface-variant">
                    {voiceTestStatus || 'Test voice clarity in selected language'}
                  </span>
                  {groqTermsUrl && (
                    <a
                      href={groqTermsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-label text-label-sm text-light-primary underline"
                    >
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
                        user.name.split(/\s+/)[0] || 'Friend',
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
                        if (res.voiceName) {
                          setVoiceTestStatus(`Speaking with: ${res.voiceName}`);
                        }
                      }
                    })();
                  }}
                  className="min-h-10 px-gutter-md rounded-DEFAULT bg-light-secondary-container text-light-primary font-label text-label-sm inline-flex items-center gap-1 shrink-0"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    volume_up
                  </span>
                  <span>Test Voice</span>
                </button>
              </div>
            </div>
          </section>

          {/* Call Ringtone Selector */}
          <section aria-label="Call Ringtone" className="flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-headline-sm text-light-on-surface">Call Ringtone</h2>
            <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm divide-y divide-light-outline-variant/40">
              {RINGTONE_OPTIONS.map((tone) => {
                const selected = (settings.ringtone || 'marimba') === tone.id;
                const playing = previewingRingtone === tone.id;
                return (
                  <div
                    key={tone.id}
                    className="p-gutter-md flex items-center justify-between gap-gutter-sm"
                  >
                    <button
                      type="button"
                      onClick={() => void updateSettings({ ringtone: tone.id })}
                      className="flex items-center gap-gutter-sm min-w-0 flex-1 text-left"
                    >
                      <span
                        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                          selected
                            ? 'bg-light-primary text-light-on-primary'
                            : 'bg-light-surface-container-low text-light-on-surface-variant'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                          {selected ? 'check' : tone.icon}
                        </span>
                      </span>
                      <div className="min-w-0">
                        <p className="font-title text-title-md text-light-on-surface truncate">
                          {tone.label}
                        </p>
                        <p className="font-body text-body-md text-light-on-surface-variant truncate">
                          {tone.description}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handlePreviewRingtone(tone.id)}
                      aria-label={playing ? `Stop ${tone.label}` : `Preview ${tone.label}`}
                      className={`min-h-10 px-gutter-sm rounded-DEFAULT font-label text-label-sm inline-flex items-center gap-1 shrink-0 ${
                        playing
                          ? 'bg-light-primary text-light-on-primary'
                          : 'bg-light-surface-container-low text-light-primary hover:bg-light-secondary-container'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        {playing ? 'stop' : 'play_arrow'}
                      </span>
                      <span>{playing ? 'Stop' : 'Play'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Logout */}
          <section className="pt-gutter-xs">
            <button
              type="button"
              onClick={() => setShowLogoutConfirm(true)}
              className="w-full min-h-14 rounded-md bg-light-error text-light-on-error shadow-sm font-label text-label-lg flex items-center justify-center gap-gutter-sm hover:opacity-90"
            >
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                logout
              </span>
              <span>Log Out</span>
            </button>
            <p className="mt-gutter-sm text-center font-mono text-label-sm text-light-on-surface-variant">
              v.0.06
            </p>
          </section>
        </main>

        <BottomNav current="settings" />
      </div>

      {showLogoutConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="logout-confirm-title"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center px-page-margin"
        >
          <div className="w-full max-w-[340px] rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-xl p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center gap-gutter-sm">
              <div className="w-10 h-10 rounded-full bg-light-error-container text-light-on-error-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                  logout
                </span>
              </div>
              <div>
                <h2 id="logout-confirm-title" className="font-title text-title-lg text-light-on-surface">
                  Confirm Logout
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Are you sure you want to log out{user.name ? ` of ${user.name}` : ''}?
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-gutter-sm pt-gutter-xs">
              <button
                type="button"
                onClick={() => setShowLogoutConfirm(false)}
                className="min-h-12 rounded-md bg-light-surface-container-low text-light-on-surface font-label text-label-md hover:bg-light-surface-container-high"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowLogoutConfirm(false);
                  logout();
                }}
                className="min-h-12 rounded-md bg-light-error text-light-on-error font-label text-label-md hover:opacity-90"
              >
                Yes, Log Out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
