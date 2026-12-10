import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { RealtimeChannel } from '@supabase/supabase-js';
import {
  AppSettings,
  CallLogEntry,
  FamilyMember,
  Reminder,
  Screen,
  UserProfile,
  UserRole,
  VoiceLanguage,
} from '../types';
import { DEFAULT_SETTINGS } from '../data/categories';
import { formatCallDuration, formatTime12h, getIstClock, isReminderDueNow } from '../utils/formatters';
import { ringtoneService } from '../services/ringtoneService';
import { speechService } from '../services/speechService';
import { subscribeForegroundFcmMessages } from '../lib/firebase';
import {
  notifyNativeAndroidUser,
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

const EMPTY_USER: UserProfile = {
  id: undefined,
  name: '',
  phone: '',
  role: 'caregiver',
  avatarUrl: '',
  onboarded: false,
};

function loadSessionUser(): UserProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    window.localStorage.removeItem(LEGACY_SEED_KEY);
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserProfile;
    if (!parsed.id || !parsed.phone) return null;
    return parsed;
  } catch {
    return null;
  }
}

function getInitialScreen(hasUser: boolean, sbReady: boolean): Screen {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if ((params.get('invite') || params.get('phone')) && !hasUser) {
      return 'login';
    }
  }
  return hasUser && sbReady ? 'home' : 'splash';
}

interface CareConnectContextValue {
  screen: Screen;
  navigate: (
    screen: Screen,
    opts?: { reminderId?: string; memberId?: string; tab?: 'all' | 'upcoming' | 'completed' | 'missed' | 'reports' },
  ) => void;
  remindersTab: 'all' | 'upcoming' | 'completed' | 'missed' | 'reports';
  setRemindersTab: (tab: 'all' | 'upcoming' | 'completed' | 'missed' | 'reports') => void;
  supabaseReady: boolean;
  dbLoading: boolean;
  dbError: string | null;
  clearDbError: () => void;
  user: UserProfile;
  lookupAccountByPhone: (phone: string) => Promise<UserProfile | null>;
  saveUserProfile: (input: {
    name: string;
    phone: string;
    role: UserRole;
    avatarUrl: string;
  }) => Promise<UserProfile>;
  logout: () => void;
  familyMembers: FamilyMember[];
  registeredPhones: string[];
  isPhoneRegistered: (phone: string) => boolean;
  addFamilyMember: (input: {
    name: string;
    relationship: string;
    phone: string;
    preferredLanguage: VoiceLanguage;
  }) => Promise<FamilyMember>;
  editFamilyMember: (
    id: string,
    input: {
      name: string;
      relationship: string;
      phone: string;
      preferredLanguage: VoiceLanguage;
    },
  ) => Promise<FamilyMember>;
  deleteFamilyMember: (id: string) => Promise<void>;
  reminders: Reminder[];
  isIncomingReminderForMe: (reminder: Reminder) => boolean;
  saveReminder: (reminder: Omit<Reminder, 'id'> & { id?: string }) => Promise<Reminder>;
  deleteReminder: (id: string) => Promise<void>;
  togglePauseReminder: (id: string) => Promise<void>;
  retryMissedReminder: (id: string) => Promise<void>;
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  callLogs: CallLogEntry[];
  editingReminderId: string | null;
  preselectedMemberId: string | null;
  activeCallReminder: Reminder | null;
  activeCallLanguage: VoiceLanguage;
  setActiveCallLanguage: (lang: VoiceLanguage) => void;
  ringReceiverNow: (reminder: Reminder) => Promise<void>;
  triggerIncomingCall: (reminder: Reminder) => void;
  acceptIncomingCall: () => void;
  declineIncomingCall: () => void;
  endActiveCall: (
    durationSeconds: number,
    report?: { confirmedDone?: boolean; snoozeMinutes?: number; summary?: string },
  ) => void;
  missedCallNotice: string | null;
  clearMissedCallNotice: () => void;
  callFeedbackNotice: string | null;
  clearCallFeedbackNotice: () => void;
  incomingScheduleNotice: string | null;
  clearIncomingScheduleNotice: () => void;
  latestCallReport: CallLogEntry | null;
  clearLatestCallReport: () => void;
  pushReady: boolean;
  enableLockscreenNotifications: () => Promise<{ ok: boolean; error?: string; deviceCount?: number }>;
  refreshWorkspace: () => Promise<void>;
}

const CareConnectContext = createContext<CareConnectContextValue | null>(null);

export const CareConnectProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [initialUser] = useState<UserProfile | null>(() => loadSessionUser());
  const [supabaseReady] = useState<boolean>(() => isSupabaseConfigured());
  const [dbLoading, setDbLoading] = useState<boolean>(false);
  const [dbError, setDbError] = useState<string | null>(null);

  const [user, setUser] = useState<UserProfile>(initialUser || EMPTY_USER);
  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>([]);
  const [registeredPhones, setRegisteredPhones] = useState<string[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [callLogs, setCallLogs] = useState<CallLogEntry[]>([]);

  const [screen, setScreen] = useState<Screen>(() =>
    getInitialScreen(Boolean(initialUser?.id), isSupabaseConfigured()),
  );
  const [returnScreen, setReturnScreen] = useState<Screen>('home');
  const [editingReminderId, setEditingReminderId] = useState<string | null>(null);
  const [preselectedMemberId, setPreselectedMemberId] = useState<string | null>(null);
  const [remindersTab, setRemindersTab] = useState<
    'all' | 'upcoming' | 'completed' | 'missed' | 'reports'
  >('all');
  const [activeCallReminder, setActiveCallReminder] = useState<Reminder | null>(null);
  const [activeCallLanguage, setActiveCallLanguage] = useState<VoiceLanguage>('en');
  const [missedCallNotice, setMissedCallNotice] = useState<string | null>(null);
  const [callFeedbackNotice, setCallFeedbackNotice] = useState<string | null>(null);
  const [incomingScheduleNotice, setIncomingScheduleNotice] = useState<string | null>(null);
  const [latestCallReport, setLatestCallReport] = useState<CallLogEntry | null>(null);
  const [pushReady, setPushReady] = useState<boolean>(false);

  const liveChannelRef = useRef<RealtimeChannel | null>(null);
  const pendingIncomingRef = useRef<{ reminderId: string; autoAccept: boolean } | null>(null);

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

  const persistSession = useCallback((nextUser: UserProfile | null) => {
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

  const refreshWorkspaceForUser = useCallback(async (userId: string, userPhone: string) => {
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
    (reminder: Reminder) => {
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

      if (
        typeof window !== 'undefined' &&
        document.visibilityState === 'hidden'
      ) {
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
                } as NotificationOptions,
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

  // Initial load, Postgres Changes, & Cross-Browser Live Call Broadcast Channel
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
          void refreshWorkspaceForUser(user.id!, user.phone);
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'family_members', filter: `user_id=eq.${user.id}` },
        () => {
          void refreshWorkspaceForUser(user.id!, user.phone);
        },
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'call_logs', filter: `user_id=eq.${user.id}` },
        () => {
          void refreshWorkspaceForUser(user.id!, user.phone);
        },
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'cc_users' },
        () => {
          void refreshWorkspaceForUser(user.id!, user.phone);
        },
      )
      .subscribe();

    const liveChannel = client
      .channel('careconnect-live-calls', {
        config: { broadcast: { self: false } },
      })
      .on('broadcast', { event: 'incoming_call' }, ({ payload }) => {
        const data = payload as { targetPhone?: string; reminder?: Reminder };
        if (data?.targetPhone && data?.reminder && phonesMatch(data.targetPhone, user.phone)) {
          triggerIncomingCallRef.current(data.reminder);
        }
      })
      .on('broadcast', { event: 'reminder_scheduled' }, ({ payload }) => {
        const data = payload as { targetPhone?: string; reminder?: Reminder };
        if (data?.targetPhone && data?.reminder && phonesMatch(data.targetPhone, user.phone)) {
          const rem = data.reminder;
          setReminders((prev) => {
            const exists = prev.some((r) => r.id === rem.id);
            return exists ? prev.map((r) => (r.id === rem.id ? rem : r)) : [rem, ...prev];
          });
          setIncomingScheduleNotice(
            `${rem.callerName || 'Caregiver'} set call for ${formatTime12h(rem.time)} (${rem.title})`,
          );
          void refreshWorkspaceForUser(user.id!, user.phone);
        }
      })
      .on('broadcast', { event: 'call_outcome' }, ({ payload }) => {
        const data = payload as {
          targetCaregiverId?: string;
          reminderId?: string;
          memberName?: string;
          title?: string;
          language?: VoiceLanguage;
          outcome?: 'completed' | 'declined' | 'missed';
          durationSeconds?: number;
          confirmedDone?: boolean;
          summary?: string;
        };
        if (data?.targetCaregiverId === user.id) {
          const reportEntry: CallLogEntry = {
            id: `live-${Date.now()}`,
            reminderId: data.reminderId || '',
            title: data.title || 'Voice Reminder',
            memberName: data.memberName || 'Family Member',
            language: data.language || 'en',
            outcome: data.outcome || 'completed',
            timestamp: new Date().toISOString(),
            durationSeconds: data.durationSeconds || 0,
            summary: data.summary,
            confirmedDone: data.confirmedDone,
          };
          setLatestCallReport(reportEntry);
          if (data.outcome === 'completed') {
            setCallFeedbackNotice(
              `${data.memberName} ended the call (${formatCallDuration(data.durationSeconds || 0)})${
                data.confirmedDone ? ' • Confirmed Done ✓' : ' • Needs Follow-up'
              }.`,
            );
          } else {
            setMissedCallNotice(
              `Missed call report: ${data.memberName} did not answer "${data.title}".`,
            );
          }
          void refreshWorkspaceForUser(user.id!, user.phone);
        }
      })
      .subscribe();

    liveChannelRef.current = liveChannel;

    const syncInterval = window.setInterval(() => {
      void refreshWorkspaceForUser(user.id!, user.phone);
    }, 15000);

    return () => {
      window.clearInterval(syncInterval);
      liveChannelRef.current = null;
      void client.removeChannel(dbChannel);
      void client.removeChannel(liveChannel);
    };
  }, [user.id, user.phone, supabaseReady, refreshWorkspaceForUser]);

  const navigate = useCallback(
    (
      next: Screen,
      opts?: {
        reminderId?: string;
        memberId?: string;
        tab?: 'all' | 'upcoming' | 'completed' | 'missed' | 'reports';
      },
    ) => {
      setEditingReminderId(opts?.reminderId ?? null);
      setPreselectedMemberId(opts?.memberId ?? null);
      if (opts?.tab) {
        setRemindersTab(opts.tab);
      } else if (next === 'reminders') {
        setRemindersTab('all');
      }
      if (next !== 'incoming-call' && next !== 'active-call') {
        ringtoneService.stop();
        speechService.stop();
      }
      setScreen(next);
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    },
    [],
  );

  const clearDbError = useCallback(() => setDbError(null), []);

  const lookupAccountByPhone = useCallback(
    async (phone: string): Promise<UserProfile | null> => {
      setDbError(null);
      const found = await findUserByPhone(phone);
      if (found) {
        setUser(found);
        persistSession(found);
        await refreshWorkspaceForUser(found.id!, found.phone);
      }
      return found;
    },
    [persistSession, refreshWorkspaceForUser],
  );

  const saveUserProfile = useCallback(
    async (input: {
      name: string;
      phone: string;
      role: UserRole;
      avatarUrl: string;
    }): Promise<UserProfile> => {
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
    (phone: string) => {
      const d = phoneDigits(phone);
      return d.length >= 7 && registeredPhones.includes(d);
    },
    [registeredPhones],
  );

  const isIncomingReminderForMe = useCallback(
    (reminder: Reminder) => phonesMatch(reminder.memberPhone, user.phone),
    [user.phone],
  );

  const addFamilyMember = useCallback(
    async (input: {
      name: string;
      relationship: string;
      phone: string;
      preferredLanguage: VoiceLanguage;
    }): Promise<FamilyMember> => {
      if (!user.id) throw new Error('Please sign in first.');
      setDbError(null);
      const created = await insertFamilyMember(user.id, input);
      setFamilyMembers((prev) => [...prev, created]);
      return created;
    },
    [user.id],
  );

  const editFamilyMember = useCallback(
    async (
      id: string,
      input: {
        name: string;
        relationship: string;
        phone: string;
        preferredLanguage: VoiceLanguage;
      },
    ): Promise<FamilyMember> => {
      setDbError(null);
      const updated = await updateFamilyMemberRow(id, input);
      setFamilyMembers((prev) => prev.map((m) => (m.id === id ? updated : m)));
      setReminders((prev) =>
        prev.map((r) =>
          r.memberId === id ? { ...r, memberName: updated.name, memberPhone: updated.phone } : r,
        ),
      );
      return updated;
    },
    [],
  );

  const deleteFamilyMember = useCallback(async (id: string) => {
    setDbError(null);
    await removeFamilyMember(id);
    setFamilyMembers((prev) => prev.filter((m) => m.id !== id));
  }, []);

  const saveReminder = useCallback(
    async (input: Omit<Reminder, 'id'> & { id?: string }): Promise<Reminder> => {
      if (!user.id) throw new Error('Please sign in first.');
      setDbError(null);
      const saved = await upsertReminderRow(user.id, input);
      const enriched: Reminder = {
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

  const deleteReminder = useCallback(async (id: string) => {
    setDbError(null);
    await deleteReminderRow(id);
    setReminders((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const togglePauseReminder = useCallback(
    async (id: string) => {
      const target = reminders.find((r) => r.id === id);
      if (!target) return;
      const nextStatus = target.status === 'paused' ? 'upcoming' : 'paused';
      setReminders((prev) => prev.map((r) => (r.id === id ? { ...r, status: nextStatus } : r)));
      await patchReminderRow(id, { status: nextStatus });
    },
    [reminders],
  );

  const retryMissedReminder = useCallback(async (id: string) => {
    setReminders((prev) =>
      prev.map((r) =>
        r.id === id ? { ...r, status: 'upcoming', lastTriggeredKey: undefined } : r,
      ),
    );
    await patchReminderRow(id, { status: 'upcoming', lastTriggeredKey: null });
  }, []);

  const updateSettings = useCallback(
    async (patch: Partial<AppSettings>) => {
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
    async (reminder: Reminder) => {
      if (phonesMatch(reminder.memberPhone, user.phone)) {
        triggerIncomingCall(reminder);
        return;
      }

      const payloadReminder: Reminder = {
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

      const pushRes = await triggerRemoteCallPush(reminder.memberPhone, payloadReminder);
      const registered = isPhoneRegistered(reminder.memberPhone);
      setCallFeedbackNotice(
        pushRes.sent > 0
          ? `Ringing ${reminder.memberName} (${reminder.memberPhone}) — lockscreen & live alert sent.`
          : registered
            ? `Ringing ${reminder.memberName} (${reminder.memberPhone}) on their open CareConnect screen...`
            : `Sent live call signal to ${reminder.memberName} (${reminder.memberPhone}). Ask them to allow notifications on their phone for lockscreen alerts.`,
      );
    },
    [isPhoneRegistered, triggerIncomingCall, user.avatarUrl, user.name, user.phone],
  );

  const recordOutcomeAndReport = useCallback(
    async (
      reminder: Reminder,
      outcome: 'completed' | 'declined' | 'missed',
      durationSeconds: number,
      report?: { confirmedDone?: boolean; snoozeMinutes?: number; summary?: string },
    ) => {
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
          const sDate = snoozedIst.dateStr;
          const sTime = snoozedIst.hhmm;
          void patchReminderRow(reminder.id, {
            status: 'upcoming',
            date: sDate,
            time: sTime,
            lastTriggeredKey: null,
          }).catch(() => {});
        } else {
          void patchReminderRow(reminder.id, {
            status: outcome === 'completed' ? 'completed' : 'missed',
            completedAt: completedAt || null,
          }).catch(() => {});
        }

        // Save report to the setter's (caregiver's) account so they receive the report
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
        // Also save a copy under the receiver's own history if different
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
      setReminders((prev) =>
        prev.map((r) => (r.id === activeCallReminder.id ? { ...r, status: 'missed' } : r)),
      );
      void recordOutcomeAndReport(activeCallReminder, 'declined', 0);
    }
    setActiveCallReminder(null);
    setScreen(returnScreen);
  }, [activeCallReminder, recordOutcomeAndReport, returnScreen]);

  const endActiveCall = useCallback(
    (
      durationSeconds: number,
      report?: { confirmedDone?: boolean; snoozeMinutes?: number; summary?: string },
    ) => {
      ringtoneService.stop();
      speechService.stop();
      if (activeCallReminder) {
        const completedAt = new Date().toISOString();
        if (report?.snoozeMinutes) {
          const snoozedIst = getIstClock(new Date(Date.now() + report.snoozeMinutes * 60000));
          const sDate = snoozedIst.dateStr;
          const sTime = snoozedIst.hhmm;
          setReminders((prev) =>
            prev.map((r) =>
              r.id === activeCallReminder.id
                ? { ...r, status: 'upcoming', date: sDate, time: sTime, lastTriggeredKey: undefined }
                : r,
            ),
          );
        } else {
          setReminders((prev) =>
            prev.map((r) =>
              r.id === activeCallReminder.id ? { ...r, status: 'completed', completedAt } : r,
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

  // Real-time 1-second reminder scheduler: ONLY rings when THIS logged-in user is the receiver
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
        // Phone screen is off / app backgrounded: ask backend Web Push + FCM to wake the lockscreen
        void triggerRemoteCallPush(user.phone, due, true);
      } else if (supabaseReady) {
        void patchReminderRow(due.id, { lastTriggeredKey: key }).catch(() => {});
      }
      triggerIncomingCall({ ...due, lastTriggeredKey: key });
    };

    const interval = window.setInterval(checkDueReminders, 1000);
    return () => window.clearInterval(interval);
  }, [reminders, screen, supabaseReady, triggerIncomingCall, user.phone]);

  // Auto-mark unanswered incoming calls as missed after 90 seconds
  useEffect(() => {
    if (screen !== 'incoming-call' || !activeCallReminder) return;
    const timeout = window.setTimeout(() => {
      ringtoneService.stop();
      setReminders((prev) =>
        prev.map((r) => (r.id === activeCallReminder.id ? { ...r, status: 'missed' } : r)),
      );
      void recordOutcomeAndReport(activeCallReminder, 'missed', 0);
      setActiveCallReminder(null);
      setScreen(returnScreen);
    }, 90000);

    return () => window.clearTimeout(timeout);
  }, [activeCallReminder, recordOutcomeAndReport, returnScreen, screen]);

  const openPushReminder = useCallback(
    async (reminderId: string, autoAccept: boolean) => {
      let target = reminders.find((r) => r.id === reminderId) || null;
      if (!target) {
        target = await fetchPushReminderById(reminderId);
      }
      if (!target) return;
      if (autoAccept) {
        setActiveCallReminder(target);
        setActiveCallLanguage(target.language);
        ringtoneService.stop();
        ringtoneService.playConnectedChime();
        speechService.unlock();
        setScreen('active-call');
      } else {
        triggerIncomingCall(target);
      }
    },
    [reminders, triggerIncomingCall],
  );

  // Open pending call when launched from lockscreen notification (?incoming=...)
  useEffect(() => {
    const pending = pendingIncomingRef.current;
    if (!pending || !user.id) return;
    pendingIncomingRef.current = null;
    void openPushReminder(pending.reminderId, pending.autoAccept);
  }, [openPushReminder, reminders.length, user.id]);

  // Handle Service Worker notification click while app was backgrounded
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onSwMessage = (event: MessageEvent) => {
      const data = event.data as {
        type?: string;
        reminderId?: string;
        autoAccept?: boolean;
      };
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

  // Keep lockscreen Web Push & Android native FCM synced whenever user unlocks / returns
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

export function useCareConnect(): CareConnectContextValue {
  const ctx = useContext(CareConnectContext);
  if (!ctx) {
    throw new Error('useCareConnect must be used inside CareConnectProvider');
  }
  return ctx;
}
