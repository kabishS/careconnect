export type VoiceLanguage = 'en' | 'ta' | 'hi' | 'te' | 'ml';

export type RingtoneId =
  | 'marimba'
  | 'temple_bell'
  | 'soft_piano'
  | 'morning_flute'
  | 'urgent_pulse';

export type BuiltInCategory = 'medicine' | 'water' | 'homework' | 'daily';

export type ReminderCategory = BuiltInCategory | (string & {});

export type ReminderStatus = 'upcoming' | 'completed' | 'missed' | 'paused';

export type RepeatFrequency = 'daily' | 'once' | 'weekdays' | 'weekly';

export type UserRole = 'caregiver' | 'receiver';

export type Screen =
  | 'splash'
  | 'login'
  | 'home'
  | 'set-reminder'
  | 'reminders'
  | 'family'
  | 'settings'
  | 'incoming-call'
  | 'active-call';

export interface UserProfile {
  id?: string;
  name: string;
  phone: string;
  role: UserRole;
  avatarUrl: string;
  onboarded: boolean;
}

export interface FamilyMember {
  id: string;
  name: string;
  shortName: string;
  relationship: string;
  phone: string;
  preferredLanguage: VoiceLanguage;
  status: 'connected' | 'pending';
  avatarUrl: string;
}

export interface Reminder {
  id: string;
  userId?: string;
  callerName?: string;
  callerAvatarUrl?: string;
  memberId: string;
  memberName: string;
  memberPhone: string;
  title: string;
  messageEn: string;
  messageTa: string;
  category: ReminderCategory;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm (24h)
  repeat: RepeatFrequency;
  language: VoiceLanguage;
  status: ReminderStatus;
  lastTriggeredKey?: string; // YYYY-MM-DD HH:mm
  completedAt?: string;
}

export interface AppSettings {
  defaultLanguage: VoiceLanguage;
  fullScreenCallAlerts: boolean;
  missedReminderAlerts: boolean;
  speakingSpeed: 'calm' | 'normal';
  autoSpeakerphone: boolean;
  ringtone: RingtoneId;
  preferredVoice: string;
}

export interface CallLogEntry {
  id: string;
  reminderId: string;
  title: string;
  memberName: string;
  language: VoiceLanguage;
  outcome: 'completed' | 'declined' | 'missed';
  timestamp: string;
  durationSeconds: number;
  summary?: string;
  confirmedDone?: boolean;
}
