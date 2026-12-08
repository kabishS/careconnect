import { Reminder, UserProfile } from '../types';

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function isIosBrowserWithoutPwaInstall(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/i.test(ua);
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return isIos && !isStandalone;
}

async function getVapidPublicKey(): Promise<string | null> {
  try {
    const res = await fetch('/api/push/vapid-public-key');
    if (!res.ok) return null;
    const data = (await res.json()) as { publicKey?: string };
    return data.publicKey || null;
  } catch {
    return null;
  }
}

async function registerSubscriptionWithServer(
  user: UserProfile,
  subscription: PushSubscription,
): Promise<{ ok: boolean; deviceCount?: number; error?: string }> {
  const res = await fetch('/api/push/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId: user.id,
      phone: user.phone,
      subscription: subscription.toJSON(),
      timezoneOffsetMinutes: new Date().getTimezoneOffset(),
    }),
  });
  if (!res.ok) {
    return { ok: false, error: 'Failed to register device with push server.' };
  }
  const data = (await res.json()) as { deviceCount?: number };
  return { ok: true, deviceCount: data.deviceCount };
}

function keysMatch(sub: PushSubscription, vapidKey: string): boolean {
  const existing = sub.options?.applicationServerKey;
  if (!existing) return false;
  const expected = urlBase64ToUint8Array(vapidKey);
  const actual = new Uint8Array(existing);
  if (actual.length !== expected.length) return false;
  for (let i = 0; i < actual.length; i += 1) {
    if (actual[i] !== expected[i]) return false;
  }
  return true;
}

export function isInsecureMobileHttp(): boolean {
  if (typeof window === 'undefined') return false;
  return !window.isSecureContext && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1';
}

async function ensureFreshSubscription(): Promise<{ sub: PushSubscription | null; error?: string }> {
  const reg = await navigator.serviceWorker.ready;
  const vapidKey = await getVapidPublicKey();
  if (!vapidKey) {
    return { sub: null, error: 'Push server key unavailable.' };
  }

  let sub = await reg.pushManager.getSubscription();
  if (sub && !keysMatch(sub, vapidKey)) {
    await sub.unsubscribe().catch(() => undefined);
    sub = null;
  }

  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidKey),
    });
  }

  return { sub };
}

export async function enableLockscreenPush(
  user: UserProfile,
): Promise<{ ok: boolean; error?: string; deviceCount?: number }> {
  if (!user.phone) {
    return { ok: false, error: 'Sign in with your mobile number first.' };
  }
  if (isInsecureMobileHttp()) {
    return {
      ok: false,
      error: 'Lockscreen push requires HTTPS (not http:// IP). Open your deployed HTTPS CareConnect URL.',
    };
  }
  if (!isWebPushSupported()) {
    if (isIosBrowserWithoutPwaInstall()) {
      return {
        ok: false,
        error: 'On iPhone, tap Share → Add to Home Screen first, then open CareConnect to enable lockscreen alerts.',
      };
    }
    return { ok: false, error: 'Push notifications are not supported in this browser.' };
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }
  if (permission !== 'granted') {
    return {
      ok: false,
      error: 'Notifications are blocked. Allow notifications in browser/site settings.',
    };
  }

  const { sub, error } = await ensureFreshSubscription();
  if (!sub) {
    return { ok: false, error: error || 'Could not subscribe device.' };
  }

  return registerSubscriptionWithServer(user, sub);
}

export async function syncExistingPushSubscription(user: UserProfile): Promise<boolean> {
  if (!user.phone || !isWebPushSupported() || isInsecureMobileHttp()) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    const { sub } = await ensureFreshSubscription();
    if (!sub) return false;
    const res = await registerSubscriptionWithServer(user, sub);
    return res.ok;
  } catch {
    return false;
  }
}

export async function disableLockscreenPush(): Promise<void> {
  if (!isWebPushSupported()) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    await fetch('/api/push/unsubscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: sub.endpoint }),
    }).catch(() => {});
    await sub.unsubscribe();
  } catch {
    // Ignore
  }
}

export async function triggerRemoteCallPush(
  targetPhone: string,
  reminder: Reminder,
  forceNotification = false,
): Promise<{ sent: number; reason?: string }> {
  try {
    const res = await fetch('/api/push/ring', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetPhone, reminder, forceNotification }),
    });
    if (!res.ok) return { sent: 0 };
    const data = (await res.json()) as { sent?: number; reason?: string };
    return { sent: data.sent || 0, reason: data.reason };
  } catch {
    return { sent: 0 };
  }
}

export async function syncRemindersToPushServer(reminders: Reminder[]): Promise<void> {
  try {
    await fetch('/api/push/sync-reminders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reminders }),
    });
  } catch {
    // Ignore
  }
}

export async function fetchPushReminderById(reminderId: string): Promise<Reminder | null> {
  try {
    const res = await fetch(`/api/push/reminder?id=${encodeURIComponent(reminderId)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { reminder?: Reminder };
    return data.reminder || null;
  } catch {
    return null;
  }
}
