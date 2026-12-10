import { Reminder } from '../types';

export interface CareConnectAndroidInterface {
  onUserSignedIn?: (userId: string, phone: string, name: string) => void;
  setSpeakerphoneOn?: (enabled: boolean) => void;
  showIncomingCall?: (payloadJson: string) => void;
  canUseFullScreenIntent?: () => boolean;
  openFullScreenIntentSettings?: () => void;
}

declare global {
  interface Window {
    CareConnectAndroid?: CareConnectAndroidInterface;
  }
}

export function isRunningInNativeAndroidApp(): boolean {
  return typeof window !== 'undefined' && Boolean(window.CareConnectAndroid);
}

export function notifyNativeAndroidUser(userId?: string, phone?: string, name?: string): void {
  if (!userId || !phone || typeof window === 'undefined') return;
  try {
    window.CareConnectAndroid?.onUserSignedIn?.(userId, phone, name || '');
  } catch {
    // Ignore outside native WebView
  }
}

export function setNativeAndroidSpeakerphone(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.CareConnectAndroid?.setSpeakerphoneOn?.(enabled);
  } catch {
    // Ignore outside native WebView
  }
}

export function triggerNativeAndroidFullScreenCall(reminder: Reminder): boolean {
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

export function canNativeAndroidUseFullScreenIntent(): boolean {
  if (typeof window === 'undefined' || !window.CareConnectAndroid?.canUseFullScreenIntent) {
    return false;
  }
  try {
    return window.CareConnectAndroid.canUseFullScreenIntent();
  } catch {
    return false;
  }
}

export function openNativeAndroidFullScreenSettings(): void {
  if (typeof window === 'undefined') return;
  try {
    window.CareConnectAndroid?.openFullScreenIntentSettings?.();
  } catch {
    // Ignore
  }
}
