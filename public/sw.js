const CACHE_NAME = 'careconnect-pwa-v5';
const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/badge-96.png',
  '/icons/icon.svg',
  '/icons/icon-maskable.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => undefined),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      ),
    ),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.pathname.startsWith('/api/')) return;

  // Cache-first for Google Fonts & local static assets
  if (
    url.origin === 'https://fonts.googleapis.com' ||
    url.origin === 'https://fonts.gstatic.com' ||
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icons/')
  ) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
    return;
  }

  // Network-first with cache fallback for navigation & app shell
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request).then((cached) => cached || caches.match('/index.html'))),
    );
  }
});

self.addEventListener('push', (event) => {
  let raw = {};
  try {
    raw = event.data ? event.data.json() : {};
  } catch {
    raw = { title: 'CareConnect Voice Reminder', messagePreview: event.data?.text() || '' };
  }

  // Support both Web Push JSON payloads and Firebase FCM data/notification envelopes
  const data = raw.data && typeof raw.data === 'object' ? { ...raw, ...raw.data } : raw;
  const reminderId = String(data.reminderId || '');
  const callerName = String(data.callerName || 'CareConnect');
  const title = String(data.title || raw.notification?.title || 'Voice Reminder');
  const memberName = String(data.memberName || '');
  const preview = String(
    data.messagePreview || raw.notification?.body || 'Tap to answer your CareConnect voice call.',
  );

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.visibilityState === 'visible') {
          client.postMessage({
            type: 'CARECONNECT_INCOMING_CALL',
            reminderId,
            autoAccept: false,
          });
        }
      }

      const notifTitle = `Incoming Call from ${callerName}`;
      const notifBody = memberName
        ? `${memberName} • ${title}: "${preview}"`
        : `${title}: "${preview}"`;

      return self.registration.showNotification(notifTitle, {
        body: notifBody,
        icon: '/icons/icon-192.png',
        badge: '/icons/badge-96.png',
        tag: reminderId ? `careconnect-call-${reminderId}` : 'careconnect-call',
        renotify: true,
        requireInteraction: true,
        silent: false,
        vibrate: [800, 250, 800, 250, 800, 250, 1000],
        data: {
          reminderId,
        },
        actions: [
          { action: 'answer', title: 'Answer Call' },
          { action: 'decline', title: 'Decline' },
        ],
      });
    }),
  );
});

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      try {
        let appKey = event.oldSubscription?.options?.applicationServerKey;
        if (!appKey) {
          const res = await fetch('/api/push/vapid-public-key');
          if (res.ok) {
            const { publicKey } = await res.json();
            if (publicKey) {
              const padding = '='.repeat((4 - (publicKey.length % 4)) % 4);
              const base64 = (publicKey + padding).replace(/-/g, '+').replace(/_/g, '/');
              const raw = self.atob(base64);
              const arr = new Uint8Array(raw.length);
              for (let i = 0; i < raw.length; i += 1) arr[i] = raw.charCodeAt(i);
              appKey = arr.buffer;
            }
          }
        }
        if (!appKey) return;
        const newSub = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: appKey,
        });
        await fetch('/api/push/resubscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            oldEndpoint: event.oldSubscription?.endpoint || '',
            subscription: newSub.toJSON(),
          }),
        });
      } catch {
        // Ignore silent token refresh failure
      }
    })(),
  );
});

self.addEventListener('notificationclick', (event) => {
  const notification = event.notification;
  const reminderId = String(notification?.data?.reminderId || '');
  const action = event.action || '';
  notification.close();

  if (action === 'decline' && reminderId) {
    event.waitUntil(
      fetch('/api/push/decline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reminderId }),
      }).catch(() => undefined),
    );
    return;
  }

  const autoAccept = action === 'answer';
  const targetUrl = reminderId
    ? `/?incoming=${encodeURIComponent(reminderId)}${autoAccept ? '&autoAccept=1' : ''}`
    : '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.postMessage({
            type: 'CARECONNECT_INCOMING_CALL',
            reminderId,
            autoAccept,
          });
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
