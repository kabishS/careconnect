export function isFirebaseConfigured(): boolean {
  return Boolean(
    import.meta.env.VITE_FIREBASE_API_KEY &&
      import.meta.env.VITE_FIREBASE_PROJECT_ID &&
      import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID &&
      import.meta.env.VITE_FIREBASE_APP_ID,
  );
}

export async function getFirebaseFcmToken(
  reg: ServiceWorkerRegistration,
  fallbackVapidKey?: string,
): Promise<string | null> {
  if (!isFirebaseConfigured() || typeof window === 'undefined') return null;

  try {
    const [{ initializeApp, getApps }, { getMessaging, getToken, isSupported }] = await Promise.all([
      import('firebase/app'),
      import('firebase/messaging'),
    ]);

    const supported = await isSupported();
    if (!supported) return null;

    const app =
      getApps().length > 0
        ? getApps()[0]
        : initializeApp({
            apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
            authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
            projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
            storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
            messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
            appId: import.meta.env.VITE_FIREBASE_APP_ID,
          });

    const messaging = getMessaging(app);
    const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY || fallbackVapidKey;
    const token = await getToken(messaging, {
      serviceWorkerRegistration: reg,
      ...(vapidKey ? { vapidKey } : {}),
    });
    return token || null;
  } catch {
    return null;
  }
}

export async function subscribeForegroundFcmMessages(
  onIncoming: (reminderId: string, payloadData: Record<string, string>) => void,
): Promise<() => void> {
  if (!isFirebaseConfigured() || typeof window === 'undefined') return () => {};

  try {
    const [{ initializeApp, getApps }, { getMessaging, onMessage, isSupported }] = await Promise.all([
      import('firebase/app'),
      import('firebase/messaging'),
    ]);

    if (!(await isSupported())) return () => {};
    if (getApps().length === 0) {
      initializeApp({
        apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
        authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
        storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
        messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
        appId: import.meta.env.VITE_FIREBASE_APP_ID,
      });
    }
    const messaging = getMessaging(getApps()[0]);
    return onMessage(messaging, (payload) => {
      const data = (payload.data || {}) as Record<string, string>;
      if (data.reminderId) {
        onIncoming(data.reminderId, data);
      }
    });
  } catch {
    return () => {};
  }
}
