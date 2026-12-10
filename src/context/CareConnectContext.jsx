import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { DEFAULT_SETTINGS } from '../data/categories';
import { formatCallDuration, formatTime12h, getIstClock, isReminderDueNow } from '../utils/formatters';
import { ringtoneService } from '../services/ringtoneService';
import { speechService } from '../services/speechService';
import { subscribeForegroundFcmMessages } from '../lib/firebase';
import {
  notifyNativeAndroidUser,
  syncNativeAndroidReminders,
  triggerNativeAndroidFullScreenCall,
} from '../services/androidBridge';
import {
  enableLockscreenPush,
  fetchPushReminderById,
  syncExistingPushSubscription,
  syncRemindersToPushServer,
  triggerRemoteCallPush,
} from '../services/pushClient';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase';
import {
  deleteReminderRow,
  fetchUserWorkspace,
  findUserByPhone,
  insertCallLogRow,
  insertFamilyMember,
  patchReminderRow,
  phoneDigits,
  phonesMatch,
  removeFamilyMember,
  saveUserSettings,
  updateFamilyMemberRow,
  upsertReminderRow,
  upsertUserProfile,
} from '../services/careConnectDb';

const SESSION_KEY = 'careconnect_session_v1';
const LEGACY_SEED_KEY = 'careconnect_pwa_state_v1';

const EMPTY_USER = {
  id: undefined,
  name: '',
  phone: '',
  role: 'caregiver',
  avatarUrl: '',
  onboarded: false,
};

function loadSessionUser() {
  if (typeof window === 'undefined') return null;
  try {
    window.localStorage.removeItem(LEGACY_SEED_KEY);
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed.id || !parsed.phone) return null;
    return parsed;
  } catch {
    return null;
  }
}

function getInitialScreen(hasUser, sbReady) {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if ((params.get('invite') || params.get('phone')) && !hasUser) {
      return 'login';
    }
  }
  return hasUser && sbReady ? 'home' : 'splash';
}

const CareConnectContext = createContext(null);

export const CareConnectProvider = ({ children }) => {
  const [initialUser] = useState(() => loadSessionUser());
  const [supabaseReady] = useState(() => isSupabaseConfigured());
  const [dbLoading, setDbLoading] = useState(false);
  const [dbError, setDbError] = useState(null);

  const [user, setUser] = useState(initialUser || EMPTY_USER);
  const [familyMembers, setFamilyMembers] = useState([]);
  const [registeredPhones, setRegisteredPhones] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [callLogs, setCallLogs] = useState([]);

  const [screen, setScreen] = useState(() =>
    getInitialScreen(Boolean(initialUser?.id), isSupabaseConfigured()),
  );
  const [returnScreen, setReturnScreen] = useState('home');
  const [editingReminderId, setEditingReminderId] = useState(null);
  const [preselectedMemberId, setPreselectedMemberId] = useState(null);
  const [remindersTab, setRemindersTab] = useState('all');
  const [activeCallReminder, setActiveCallReminder] = useState(null);
  const [activeCallLanguage, setActiveCallLanguage] = useState('en');
  const [missedCallNotice, setMissedCallNotice] = useState(null);
  const [callFeedbackNotice, setCallFeedbackNotice] = useState(null);
  const [incomingScheduleNotice, setIncomingScheduleNotice] = useState(null);
  const [latestCallReport, setLatestCallReport] = useState(null);
  const [pushReady, setPushReady] = useState(false);

  const liveChannelRef = useRef(null);
  const pendingIncomingRef = useRef(null);

  if (typeof window !== 'undefined' && !pendingIncomingRef.current) {
    const p = new URLSearchParams(window.location.search);
    const incId = p.get('incoming');
    if (incId) {
      pendingIncomingRef.current = {
        reminderId: incId,
        autoAccept: p.get('autoAccept') === '1',
      };
      p.delete('incoming');
      p.delete('autoAccept');
      const nextQs = p.toString();
      window.history.replaceState(
        {},
        '',
        `${window.location.pathname}${nextQs ? `?${nextQs}` : ''}`,
      );
    }
  }

  const persistSession = useCallback((nextUser) => {
    try {
      if (nextUser?.id) {
        window.localStorage.setItem(SESSION_KEY, JSON.stringify(nextUser));
      } else {
        window.localStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const refreshWorkspaceForUser = useCallback(async (userId, userPhone) => {
    if (!isSupabaseConfigured()) return;
    setDbLoading(true);
    setDbError(null);
    try {
      const ws = await fetchUserWorkspace(userId, userPhone);
      setFamilyMembers(ws.familyMembers);
      setReminders(ws.reminders);
      setSettings(ws.settings);
      speechService.setPreferredVoice(ws.settings.preferredVoice);
      setCallLogs(ws.callLogs);
      setRegisteredPhones(ws.registeredPhones);
      void syncRemindersToPushServer(ws.reminders);
      void syncExistingPushSubscription({
        id: userId,
        phone: userPhone,
        name: '',
        role: 'caregiver',
        avatarUrl: '',
        onboarded: true,
      }).then((ok) => setPushReady(ok));
    } catch (err) {
      setDbError(err instanceof Error ? err.message : 'Failed to load data from Supabase.');
    } finally {
      setDbLoading(false);
    }
  }, []);

  const enableLockscreenNotifications = useCallback(async () => {
    const res = await enableLockscreenPush(user);
    if (res.ok) {
      setPushReady(true);
      void syncRemindersToPushServer(reminders);
    }
    return res;
  }, [reminders, user]);

  const refreshWorkspace = useCallback(async () => {
    if (!user.id || !user.phone) return;
    await refreshWorkspaceForUser(user.id, user.phone);
  }, [user.id, user.phone, refreshWorkspaceForUser]);

  const triggerIncomingCall = useCallback(
    (reminder) => {
      if (screen !== 'incoming-call' && screen !== 'active-call') {
        setReturnScreen(screen === 'splash' || screen === 'login' ? 'home' : screen);
      }
      setActiveCallReminder(reminder);
      setActiveCallLanguage(reminder.language);
      speechService.stop();
      if (settings.fullScreenCallAlerts) {
        ringtoneService.start(settings.ringtone || 'marimba');
      }
      setScreen('incoming-call');

      if (typeof window !== 'undefined' && document.visibilityState === 'hidden') {
        const handledNatively = triggerNativeAndroidFullScreenCall(reminder);
        if (
          !handledNatively &&
          'serviceWorker' in navigator &&
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted'
        ) {
          void navigator.serviceWorker.ready
            .then((reg) =>
              reg.showNotification(
                `Incoming Call from ${reminder.callerName || 'CareConnect'}`,
                {
                  body: `${reminder.memberName} • ${reminder.title}`,
                  icon: '/icons/icon-192.png',
                  badge: '/icons/badge-96.png',
                  tag: `careconnect-call-${reminder.id}`,
                  renotify: true,
                  requireInteraction: true,
                  silent: false,
                  vibrate: [800, 250, 800, 250, 800, 250, 1000],
                  data: { reminderId: reminder.id },
                  actions: [
                    { action: 'answer', title: 'Answer Call' },
                    { action: 'decline', title: 'Decline' },
                  ],
                },
              ),
            )
            .catch(() => {});
        }
      }
    },
    [screen, settings.fullScreenCallAlerts, settings.ringtone],
  );

  const triggerIncomingCallRef = useRef(triggerIncomingCall);
  triggerIncomingCallRef.current = triggerIncomingCall;

  useEffect(() => {
    if (!user.id || !user.phone || !supabaseReady) return;
    void refreshWorkspaceForUser(user.id, user.phone);

    const client = getSupabaseClient();
    if (!client) return;

    const dbChannel = client
      .channel(`careconnect-db-${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reminders' },
        () => {
          void refreshWorkspaceForUser(user.id, user.phone);
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'family_members', filter: `user_id=eq.${user.id}` },
        () => {
          void refreshWorkspaceForUser(user.id, user.phone);
        },
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'call_logs', filter: `user_id=eq.${user.id}` },
        () => {
          void refreshWorkspaceForUser(user.id, user.phone);
        },
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'cc_users' },
        () => {
          void refreshWorkspaceForUser(user.id, user.phone);
        },
      )
      .subscribe();

    const liveChannel = client
      .channel('careconnect-live-calls', {
        config: { broadcast: { self: false } },
      })
      .on('broadcast', { event: 'incoming_call' }, ({ payload }) => {
        const data = payload;
        if (data?.targetPhone && data?.reminder && phonesMatch(data.targetPhone, user.phone)) {
          triggerIncomingCallRef.current(data.reminder);
        }
      })
      .on('broadcast', { event: 'reminder_scheduled' }, ({ payload }) => {
        const data = payload;
        if (data?.targetPhone && data?.reminder && phonesMatch(data.targetPhone, user.phone)) {
          const rem = data.reminder;
          setReminders((prev) => {
            const exists = prev.some((r) => r.id === rem.id);
            return exists ? prev.map((r) => (r.id === rem.id ? rem : r)) : [rem, ...prev];
          });
          setIncomingScheduleNotice(
            `${rem.callerName || 'Caregiver'} set call for ${formatTime12h(rem.time)} (${rem.title})`,
          );
          if (user.id && user.phone) {
            void refreshWorkspaceForUser(user.id, user.phone);
          }
        }
      })
      .on('broadcast', { event: 'call_outcome' }, ({ payload }) => {
        const data = payload;
        if (data?.targetCaregiverId === user.id) {
          const headline = data.summary ? data.summary.split(/\r?\n---\r?\n/)[0] : '';
          setCallFeedbackNotice(
            headline ||
              `${data.memberName} ${data.outcome} "${data.title}" (${formatCallDuration(data.durationSeconds || 0)}).`,
          );
          setLatestCallReport({
            id: `live-${Date.now()}`,
            reminderId: data.reminderId || '',
            title: data.title,
            memberName: data.memberName,
            language: data.language || 'en',
            outcome: data.outcome,
            timestamp: new Date().toISOString(),
            durationSeconds: data.durationSeconds || 0,
            summary: data.summary,
            confirmedDone: data.confirmedDone,
          });
          if (data.outcome === 'missed' && settings.missedReminderAlerts) {
            setMissedCallNotice(`${data.memberName} missed "${data.title}" call.`);
          }
          if (user.id && user.phone) {
            void refreshWorkspaceForUser(user.id, user.phone);
          }
        }
      })
      .subscribe();

    liveChannelRef.current = liveChannel;

    return () => {
      void client.removeChannel(dbChannel);
      void client.removeChannel(liveChannel);
      liveChannelRef.current = null;
    };
  }, [user.id, user.phone, supabaseReady, refreshWorkspaceForUser, settings.missedReminderAlerts]);

  const navigate = useCallback((next, opts) => {
    setEditingReminderId(opts?.reminderId ?? null);
    setPreselectedMemberId(opts?.memberId ?? null);
    if (opts?.tab) {
      setRemindersTab(opts.tab);
    }
    setScreen(next);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const clearDbError = useCallback(() => setDbError(null), []);

  const peekAccountByPhone = useCallback(async (phone) => {
    setDbError(null);
    return await findUserByPhone(phone);
  }, []);

  const completeSignIn = useCallback(
    async (profile) => {
      setDbError(null);
      setUser(profile);
      persistSession(profile);
      if (profile.id) {
        await refreshWorkspaceForUser(profile.id, profile.phone);
      }
    },
    [persistSession, refreshWorkspaceForUser],
  );

  const lookupAccountByPhone = useCallback(
    async (phone) => {
      setDbError(null);
      const found = await findUserByPhone(phone);
      if (found) {
        await completeSignIn(found);
      }
      return found;
    },
    [completeSignIn],
  );

  const saveUserProfile = useCallback(
    async (input) => {
      setDbError(null);
      const saved = await upsertUserProfile(input);
      setUser(saved);
      persistSession(saved);
      if (saved.id) {
        await refreshWorkspaceForUser(saved.id, saved.phone);
      }
      return saved;
    },
    [persistSession, refreshWorkspaceForUser],
  );

  const logout = useCallback(() => {
    ringtoneService.stop();
    speechService.stop();
    persistSession(null);
    setUser(EMPTY_USER);
    setFamilyMembers([]);
    setRegisteredPhones([]);
    setReminders([]);
    setSettings(DEFAULT_SETTINGS);
    setCallLogs([]);
    setMissedCallNotice(null);
    setCallFeedbackNotice(null);
    setIncomingScheduleNotice(null);
    setLatestCallReport(null);
    setScreen('login');
  }, [persistSession]);

  const isPhoneRegistered = useCallback(
    (phone) => {
      const d = phoneDigits(phone);
      return d.length >= 7 && registeredPhones.includes(d);
    },
    [registeredPhones],
  );

  const isIncomingReminderForMe = useCallback(
    (reminder) => phonesMatch(reminder.memberPhone, user.phone),
    [user.phone],
  );

  const addFamilyMember = useCallback(
    async (input) => {
      if (!user.id) throw new Error('Please sign in first.');
      setDbError(null);
      const created = await insertFamilyMember(user.id, input);
      setFamilyMembers((prev) => [...prev, created]);
      return created;
    },
    [user.id],
  );

  const editFamilyMember = useCallback(async (id, input) => {
    setDbError(null);
    const updated = await updateFamilyMemberRow(id, input);
    setFamilyMembers((prev) => prev.map((m) => (m.id === id ? updated : m)));
    setReminders((prev) =>
      prev.map((r) =>
        r.memberId === id ? { ...r, memberName: updated.name, memberPhone: updated.phone } : r,
      ),
    );
    return updated;
  }, []);

  const deleteFamilyMember = useCallback(async (id) => {
    setDbError(null);
    await removeFamilyMember(id);
    setFamilyMembers((prev) => prev.filter((m) => m.id !== id));
  }, []);

  const saveReminder = useCallback(
    async (input) => {
      if (!user.id) throw new Error('Please sign in first.');
      setDbError(null);
      const saved = await upsertReminderRow(user.id, input);
      const enriched = {
        ...saved,
        callerName: user.name,
        callerAvatarUrl: user.avatarUrl,
      };
      setReminders((prev) => {
        const exists = prev.some((r) => r.id === enriched.id);
        return exists ? prev.map((r) => (r.id === enriched.id ? enriched : r)) : [enriched, ...prev];
      });
      void syncRemindersToPushServer([enriched]);
      if (liveChannelRef.current && !phonesMatch(enriched.memberPhone, user.phone)) {
        void liveChannelRef.current.send({
          type: 'broadcast',
          event: 'reminder_scheduled',
          payload: {
            targetPhone: enriched.memberPhone,
            reminder: enriched,
          },
        });
      }
      return enriched;
    },
    [user.id, user.name, user.avatarUrl, user.phone],
  );

  const deleteReminder = useCallback(async (id) => {
    setDbError(null);
    await deleteReminderRow(id);
    setReminders((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const togglePauseReminder = useCallback(
    async (id) => {
      const target = reminders.find((r) => r.id === id);
      if (!target) return;
      const nextStatus = target.status === 'paused' ? 'upcoming' : 'paused';
      setReminders((prev) => prev.map((r) => (r.id === id ? { ...r, status: nextStatus } : r)));
      await patchReminderRow(id, { status: nextStatus });
    },
    [reminders],
  );

  const retryMissedReminder = useCallback(async (id) => {
    setReminders((prev) =>
      prev.map((r) =>
        r.id === id ? { ...r, status: 'upcoming', lastTriggeredKey: undefined } : r,
      ),
    );
    await patchReminderRow(id, { status: 'upcoming', lastTriggeredKey: null });
  }, []);

  const updateSettings = useCallback(
    async (patch) => {
      const next = { ...settings, ...patch };
      setSettings(next);
      speechService.setPreferredVoice(next.preferredVoice);
      if (user.id && supabaseReady) {
        await saveUserSettings(user.id, next);
      }
    },
    [settings, user.id, supabaseReady],
  );

  const ringReceiverNow = useCallback(
    async (reminder) => {
      if (phonesMatch(reminder.memberPhone, user.phone)) {
        triggerIncomingCall(reminder);
        return;
      }

      const payloadReminder = {
        ...reminder,
        callerName: reminder.callerName || user.name || 'Caregiver',
        callerAvatarUrl: reminder.callerAvatarUrl ?? user.avatarUrl,
      };

      const channel = liveChannelRef.current;
      if (channel) {
        await channel.send({
          type: 'broadcast',
          event: 'incoming_call',
          payload: {
            targetPhone: reminder.memberPhone,
            reminder: payloadReminder,
          },
        });
      }

      const pushRes = await triggerRemoteCallPush(reminder.memberPhone, payloadReminder, true);

      setCallFeedbackNotice(
        pushRes.sent > 0
          ? `Ringing ${reminder.memberName}'s phone (lockscreen alert dispatched)...`
          : `Ringing ${reminder.memberName} (${reminder.memberPhone})! Make sure they are logged in or enabled alerts.`,
      );
    },
    [triggerIncomingCall, user.avatarUrl, user.name, user.phone],
  );

  const recordOutcomeAndReport = useCallback(
    async (reminder, outcome, durationSeconds, report) => {
      const completedAt = outcome === 'completed' ? new Date().toISOString() : undefined;
      const summary =
        report?.summary ||
        (outcome === 'completed'
          ? `${reminder.memberName} attended the call (${formatCallDuration(durationSeconds)}).`
          : outcome === 'declined'
            ? `${reminder.memberName} declined the call.`
            : `${reminder.memberName} missed the call.`);

      const logPayload = {
        reminderId: reminder.id,
        title: reminder.title,
        memberName: reminder.memberName,
        language: activeCallLanguage,
        outcome,
        durationSeconds,
        summary,
        confirmedDone: Boolean(report?.confirmedDone),
      };

      if (supabaseReady) {
        if (report?.snoozeMinutes) {
          const snoozedIst = getIstClock(new Date(Date.now() + report.snoozeMinutes * 60000));
          void patchReminderRow(reminder.id, {
            status: 'upcoming',
            date: snoozedIst.dateStr,
            time: snoozedIst.hhmm,
            lastTriggeredKey: null,
          }).catch(() => {});
        } else {
          const isRecurring = reminder.repeat !== 'once';
          const nextStatus = isRecurring
            ? 'upcoming'
            : outcome === 'completed'
              ? 'completed'
              : 'missed';
          void patchReminderRow(reminder.id, {
            status: nextStatus,
            completedAt: completedAt || null,
          }).catch(() => {});
        }

        const setterId = reminder.userId || user.id;
        if (setterId) {
          void insertCallLogRow(setterId, logPayload)
            .then((entry) => {
              if (setterId === user.id) {
                setCallLogs((prev) => [entry, ...prev.slice(0, 29)]);
              }
            })
            .catch(() => {});
        }
        if (user.id && reminder.userId && reminder.userId !== user.id) {
          void insertCallLogRow(user.id, logPayload)
            .then((entry) => setCallLogs((prev) => [entry, ...prev.slice(0, 29)]))
            .catch(() => {});
        }
      }

      if (liveChannelRef.current && reminder.userId) {
        void liveChannelRef.current.send({
          type: 'broadcast',
          event: 'call_outcome',
          payload: {
            targetCaregiverId: reminder.userId,
            reminderId: reminder.id,
            memberName: reminder.memberName,
            title: reminder.title,
            language: activeCallLanguage,
            outcome,
            durationSeconds,
            confirmedDone: Boolean(report?.confirmedDone),
            summary,
          },
        });
      }
    },
    [activeCallLanguage, supabaseReady, user.id],
  );

  const acceptIncomingCall = useCallback(() => {
    ringtoneService.stop();
    ringtoneService.playConnectedChime();
    speechService.unlock();
    setScreen('active-call');
  }, []);

  const declineIncomingCall = useCallback(() => {
    ringtoneService.stop();
    speechService.stop();
    if (activeCallReminder) {
      const nextStatus = activeCallReminder.repeat === 'once' ? 'missed' : 'upcoming';
      setReminders((prev) =>
        prev.map((r) => (r.id === activeCallReminder.id ? { ...r, status: nextStatus } : r)),
      );
      void recordOutcomeAndReport(activeCallReminder, 'declined', 0);
    }
    setActiveCallReminder(null);
    setScreen(returnScreen);
  }, [activeCallReminder, recordOutcomeAndReport, returnScreen]);

  const endActiveCall = useCallback(
    (durationSeconds, report) => {
      ringtoneService.stop();
      speechService.stop();
      if (activeCallReminder) {
        const completedAt = new Date().toISOString();
        if (report?.snoozeMinutes) {
          const snoozedIst = getIstClock(new Date(Date.now() + report.snoozeMinutes * 60000));
          setReminders((prev) =>
            prev.map((r) =>
              r.id === activeCallReminder.id
                ? {
                    ...r,
                    status: 'upcoming',
                    date: snoozedIst.dateStr,
                    time: snoozedIst.hhmm,
                    lastTriggeredKey: undefined,
                  }
                : r,
            ),
          );
        } else {
          const nextStatus = activeCallReminder.repeat === 'once' ? 'completed' : 'upcoming';
          setReminders((prev) =>
            prev.map((r) =>
              r.id === activeCallReminder.id ? { ...r, status: nextStatus, completedAt } : r,
            ),
          );
        }
        void recordOutcomeAndReport(activeCallReminder, 'completed', durationSeconds, report);
      }
      setActiveCallReminder(null);
      setScreen(returnScreen);
    },
    [activeCallReminder, recordOutcomeAndReport, returnScreen],
  );

  useEffect(() => {
    const checkDueReminders = () => {
      if (screen === 'incoming-call' || screen === 'active-call') return;
      if (!user.phone) return;
      const now = new Date();
      const due = reminders.find(
        (r) => phonesMatch(r.memberPhone, user.phone) && isReminderDueNow(r, now),
      );
      if (!due) return;

      const ist = getIstClock(now);
      const key = `${ist.dateStr} ${ist.hhmm}`;

      setReminders((prev) =>
        prev.map((r) => (r.id === due.id ? { ...r, lastTriggeredKey: key } : r)),
      );
      if (document.visibilityState === 'hidden') {
        void triggerRemoteCallPush(user.phone, due, true);
      } else if (supabaseReady) {
        void patchReminderRow(due.id, { lastTriggeredKey: key }).catch(() => {});
      }
      triggerIncomingCall({ ...due, lastTriggeredKey: key });
    };

    const interval = window.setInterval(checkDueReminders, 1000);
    return () => window.clearInterval(interval);
  }, [reminders, screen, supabaseReady, triggerIncomingCall, user.phone]);

  useEffect(() => {
    if (screen !== 'incoming-call' || !activeCallReminder) return;
    const timeout = window.setTimeout(() => {
      ringtoneService.stop();
      const nextStatus = activeCallReminder.repeat === 'once' ? 'missed' : 'upcoming';
      setReminders((prev) =>
        prev.map((r) => (r.id === activeCallReminder.id ? { ...r, status: nextStatus } : r)),
      );
      void recordOutcomeAndReport(activeCallReminder, 'missed', 0);
      setActiveCallReminder(null);
      setScreen(returnScreen);
    }, 90000);

    return () => window.clearTimeout(timeout);
  }, [activeCallReminder, recordOutcomeAndReport, returnScreen, screen]);

  const openPushReminder = useCallback(
    async (reminderId, autoAccept) => {
      let target = reminders.find((r) => r.id === reminderId) || null;
      if (!target) {
        target = await fetchPushReminderById(reminderId);
      }
      if (!target) return;
      if (autoAccept) {
        ringtoneService.stop();
        speechService.unlock();
        setActiveCallReminder(target);
        setActiveCallLanguage(target.language);
        setReturnScreen(screen === 'splash' || screen === 'login' ? 'home' : screen);
        setScreen('active-call');
      } else {
        triggerIncomingCall(target);
      }
    },
    [reminders, screen, triggerIncomingCall],
  );

  useEffect(() => {
    const pending = pendingIncomingRef.current;
    if (!pending) return;
    pendingIncomingRef.current = null;
    void openPushReminder(pending.reminderId, pending.autoAccept);
  }, [openPushReminder]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    const onSwMessage = (event) => {
      const data = event.data;
      if (data?.type === 'CARECONNECT_INCOMING_CALL' && data.reminderId) {
        void openPushReminder(data.reminderId, Boolean(data.autoAccept));
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    let unsubscribeFcm = () => {};
    void subscribeForegroundFcmMessages((reminderId) => {
      void openPushReminder(reminderId, false);
    }).then((unsub) => {
      unsubscribeFcm = unsub;
    });
    return () => {
      navigator.serviceWorker.removeEventListener('message', onSwMessage);
      unsubscribeFcm();
    };
  }, [openPushReminder]);

  useEffect(() => {
    if (!user.id || !user.phone) return;
    notifyNativeAndroidUser(user.id, user.phone, user.name);
    const syncNow = () => {
      notifyNativeAndroidUser(user.id, user.phone, user.name);
      void syncExistingPushSubscription(user).then((ok) => setPushReady(ok));
    };
    syncNow();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncNow();
    };
    window.addEventListener('focus', syncNow);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', syncNow);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [user]);

  useEffect(() => {
    if (!user.phone) return;
    syncNativeAndroidReminders(user.phone, reminders);
  }, [user.phone, reminders]);

  const clearMissedCallNotice = useCallback(() => setMissedCallNotice(null), []);
  const clearCallFeedbackNotice = useCallback(() => setCallFeedbackNotice(null), []);
  const clearIncomingScheduleNotice = useCallback(() => setIncomingScheduleNotice(null), []);
  const clearLatestCallReport = useCallback(() => setLatestCallReport(null), []);

  return (
    <CareConnectContext.Provider
      value={{
        screen,
        navigate,
        remindersTab,
        setRemindersTab,
        supabaseReady,
        dbLoading,
        dbError,
        clearDbError,
        user,
        peekAccountByPhone,
        completeSignIn,
        lookupAccountByPhone,
        saveUserProfile,
        logout,
        familyMembers,
        registeredPhones,
        isPhoneRegistered,
        addFamilyMember,
        editFamilyMember,
        deleteFamilyMember,
        reminders,
        isIncomingReminderForMe,
        saveReminder,
        deleteReminder,
        togglePauseReminder,
        retryMissedReminder,
        settings,
        updateSettings,
        callLogs,
        editingReminderId,
        preselectedMemberId,
        activeCallReminder,
        activeCallLanguage,
        setActiveCallLanguage,
        ringReceiverNow,
        triggerIncomingCall,
        acceptIncomingCall,
        declineIncomingCall,
        endActiveCall,
        missedCallNotice,
        clearMissedCallNotice,
        callFeedbackNotice,
        clearCallFeedbackNotice,
        incomingScheduleNotice,
        clearIncomingScheduleNotice,
        latestCallReport,
        clearLatestCallReport,
        pushReady,
        enableLockscreenNotifications,
        refreshWorkspace,
      }}
    >
      {children}
    </CareConnectContext.Provider>
  );
};

export function useCareConnect() {
  const ctx = useContext(CareConnectContext);
  if (!ctx) {
    throw new Error('useCareConnect must be used inside CareConnectProvider');
  }
  return ctx;
}
