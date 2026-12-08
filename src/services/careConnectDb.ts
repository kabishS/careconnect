import { getSupabaseClient } from '../lib/supabase';
import {
  AppSettings,
  CallLogEntry,
  FamilyMember,
  Reminder,
  RingtoneId,
  UserProfile,
  VoiceLanguage,
} from '../types';
import { DEFAULT_SETTINGS } from '../data/categories';

const LOCAL_RINGTONE_KEY = 'careconnect_ringtone_pref';
const LOCAL_VOICE_KEY = 'careconnect_voice_pref';
const LOCAL_CUSTOM_CAT_MAP_KEY = 'careconnect_custom_cat_map';

function loadCustomCategoryMap(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_CUSTOM_CAT_MAP_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveCustomCategoryEntry(reminderId: string, customCategory: string): void {
  if (typeof window === 'undefined') return;
  try {
    const map = loadCustomCategoryMap();
    map[reminderId] = customCategory;
    window.localStorage.setItem(LOCAL_CUSTOM_CAT_MAP_KEY, JSON.stringify(map));
  } catch {
    // Ignore
  }
}

function loadLocalRingtone(): RingtoneId {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS.ringtone;
  const val = window.localStorage.getItem(LOCAL_RINGTONE_KEY) as RingtoneId | null;
  return val || DEFAULT_SETTINGS.ringtone;
}

function saveLocalRingtone(id: RingtoneId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_RINGTONE_KEY, id);
  } catch {
    // Ignore
  }
}

function loadLocalVoice(): string {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS.preferredVoice;
  return window.localStorage.getItem(LOCAL_VOICE_KEY) || DEFAULT_SETTINGS.preferredVoice;
}

function saveLocalVoice(voice: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_VOICE_KEY, voice);
  } catch {
    // Ignore
  }
}

export function normalizePhone(phone: string): string {
  return phone.replace(/[^\d+]/g, '').trim();
}

export function phoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function phonesMatch(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  const da = phoneDigits(a);
  const db = phoneDigits(b);
  return da.length >= 7 && da === db;
}

interface DbUserRow {
  id: string;
  phone: string;
  name: string;
  role: 'caregiver' | 'receiver';
  avatar_url: string;
}

interface DbMemberRow {
  id: string;
  user_id: string;
  name: string;
  short_name: string;
  relationship: string;
  phone: string;
  preferred_language: VoiceLanguage;
  status: 'connected' | 'pending';
  avatar_url: string;
}

interface DbReminderRow {
  id: string;
  user_id: string;
  member_id: string | null;
  member_name: string;
  member_phone: string;
  title: string;
  message_en: string;
  message_ta: string;
  category: Reminder['category'];
  date: string;
  time: string;
  repeat: Reminder['repeat'];
  language: VoiceLanguage;
  status: Reminder['status'];
  last_triggered_key: string | null;
  completed_at: string | null;
}

interface DbSettingsRow {
  user_id: string;
  default_language: VoiceLanguage;
  full_screen_call_alerts: boolean;
  missed_reminder_alerts: boolean;
  speaking_speed: 'calm' | 'normal';
  auto_speakerphone: boolean;
  ringtone?: RingtoneId;
}

interface DbCallLogRow {
  id: string;
  reminder_id: string | null;
  title: string;
  member_name: string;
  language: VoiceLanguage;
  outcome: CallLogEntry['outcome'];
  duration_seconds: number;
  summary?: string;
  confirmed_done?: boolean;
  created_at: string;
}

function mapMember(row: DbMemberRow): FamilyMember {
  return {
    id: row.id,
    name: row.name,
    shortName: row.short_name,
    relationship: row.relationship,
    phone: row.phone,
    preferredLanguage: row.preferred_language,
    status: row.status,
    avatarUrl: row.avatar_url || '',
  };
}

function mapReminder(
  row: DbReminderRow,
  callerMap?: Map<string, { name: string; avatarUrl: string }>,
): Reminder {
  const caller = callerMap?.get(row.user_id);
  const customMap = loadCustomCategoryMap();
  const resolvedCategory = customMap[row.id] || row.category;
  return {
    id: row.id,
    userId: row.user_id,
    callerName: caller?.name,
    callerAvatarUrl: caller?.avatarUrl,
    memberId: row.member_id || '',
    memberName: row.member_name,
    memberPhone: row.member_phone,
    title: row.title,
    messageEn: row.message_en,
    messageTa: row.message_ta,
    category: resolvedCategory,
    date: row.date,
    time: row.time,
    repeat: row.repeat,
    language: row.language,
    status: row.status,
    lastTriggeredKey: row.last_triggered_key || undefined,
    completedAt: row.completed_at || undefined,
  };
}

function mapCallLog(row: DbCallLogRow): CallLogEntry {
  return {
    id: row.id,
    reminderId: row.reminder_id || '',
    title: row.title,
    memberName: row.member_name,
    language: row.language,
    outcome: row.outcome,
    timestamp: row.created_at,
    durationSeconds: row.duration_seconds,
    summary: row.summary || undefined,
    confirmedDone: Boolean(row.confirmed_done),
  };
}

export async function findUserByPhone(phone: string): Promise<UserProfile | null> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');

  const { data, error } = await client.from('cc_users').select('*');
  if (error) throw new Error(error.message);

  const match = ((data || []) as DbUserRow[]).find((u) => phonesMatch(u.phone, phone));
  if (!match) return null;

  return {
    id: match.id,
    name: match.name,
    phone: match.phone,
    role: match.role,
    avatarUrl: match.avatar_url || '',
    onboarded: true,
  };
}

export async function upsertUserProfile(profile: {
  name: string;
  phone: string;
  role: 'caregiver' | 'receiver';
  avatarUrl: string;
}): Promise<UserProfile> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');

  const normalized = normalizePhone(profile.phone);
  const { data, error } = await client
    .from('cc_users')
    .upsert(
      {
        phone: normalized,
        name: profile.name.trim(),
        role: profile.role,
        avatar_url: profile.avatarUrl || '',
      },
      { onConflict: 'phone' },
    )
    .select('*')
    .single<DbUserRow>();

  if (error) throw new Error(error.message);

  await client.from('user_settings').upsert(
    {
      user_id: data.id,
      default_language: DEFAULT_SETTINGS.defaultLanguage,
      full_screen_call_alerts: DEFAULT_SETTINGS.fullScreenCallAlerts,
      missed_reminder_alerts: DEFAULT_SETTINGS.missedReminderAlerts,
      speaking_speed: DEFAULT_SETTINGS.speakingSpeed,
      auto_speakerphone: DEFAULT_SETTINGS.autoSpeakerphone,
    },
    { onConflict: 'user_id', ignoreDuplicates: true },
  );

  return {
    id: data.id,
    name: data.name,
    phone: data.phone,
    role: data.role,
    avatarUrl: data.avatar_url || '',
    onboarded: true,
  };
}

export async function fetchUserWorkspace(
  userId: string,
  userPhone: string,
): Promise<{
  familyMembers: FamilyMember[];
  reminders: Reminder[];
  settings: AppSettings;
  callLogs: CallLogEntry[];
  registeredPhones: string[];
}> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');

  const [membersRes, allRemindersRes, usersRes, settingsRes, logsRes] = await Promise.all([
    client
      .from('family_members')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: true }),
    client.from('reminders').select('*').order('created_at', { ascending: false }),
    client.from('cc_users').select('id, phone, name, role, avatar_url'),
    client
      .from('user_settings')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle<DbSettingsRow>(),
    client
      .from('call_logs')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(30),
  ]);

  if (membersRes.error) throw new Error(membersRes.error.message);
  if (allRemindersRes.error) throw new Error(allRemindersRes.error.message);
  if (usersRes.error) throw new Error(usersRes.error.message);
  if (settingsRes.error) throw new Error(settingsRes.error.message);
  if (logsRes.error) throw new Error(logsRes.error.message);

  const users = (usersRes.data || []) as DbUserRow[];
  const callerMap = new Map<string, { name: string; avatarUrl: string }>();
  const registeredPhones: string[] = [];
  for (const u of users) {
    callerMap.set(u.id, { name: u.name, avatarUrl: u.avatar_url || '' });
    registeredPhones.push(phoneDigits(u.phone));
  }

  const relevantReminders = ((allRemindersRes.data || []) as DbReminderRow[])
    .filter((r) => r.user_id === userId || phonesMatch(r.member_phone, userPhone))
    .map((r) => mapReminder(r, callerMap));

  const s = settingsRes.data;
  const settings: AppSettings = s
    ? {
        defaultLanguage: s.default_language,
        fullScreenCallAlerts: s.full_screen_call_alerts,
        missedReminderAlerts: s.missed_reminder_alerts,
        speakingSpeed: s.speaking_speed,
        autoSpeakerphone: s.auto_speakerphone,
        ringtone: s.ringtone || loadLocalRingtone(),
        preferredVoice: loadLocalVoice(),
      }
    : { ...DEFAULT_SETTINGS, ringtone: loadLocalRingtone(), preferredVoice: loadLocalVoice() };

  return {
    familyMembers: ((membersRes.data || []) as DbMemberRow[]).map(mapMember),
    reminders: relevantReminders,
    settings,
    callLogs: ((logsRes.data || []) as DbCallLogRow[]).map(mapCallLog),
    registeredPhones,
  };
}

export async function insertFamilyMember(
  userId: string,
  input: {
    name: string;
    relationship: string;
    phone: string;
    preferredLanguage: VoiceLanguage;
  },
): Promise<FamilyMember> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');

  const trimmedName = input.name.trim();
  const shortName = trimmedName.split(/\s+/)[0] || trimmedName;

  const { data, error } = await client
    .from('family_members')
    .insert({
      user_id: userId,
      name: trimmedName,
      short_name: shortName,
      relationship: input.relationship.trim() || 'Family',
      phone: normalizePhone(input.phone),
      preferred_language: input.preferredLanguage,
      status: 'connected',
      avatar_url: '',
    })
    .select('*')
    .single<DbMemberRow>();

  if (error) throw new Error(error.message);
  return mapMember(data);
}

export async function updateFamilyMemberRow(
  memberId: string,
  input: {
    name: string;
    relationship: string;
    phone: string;
    preferredLanguage: VoiceLanguage;
  },
): Promise<FamilyMember> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');

  const trimmedName = input.name.trim();
  const shortName = trimmedName.split(/\s+/)[0] || trimmedName;

  const { data, error } = await client
    .from('family_members')
    .update({
      name: trimmedName,
      short_name: shortName,
      relationship: input.relationship.trim() || 'Family',
      phone: normalizePhone(input.phone),
      preferred_language: input.preferredLanguage,
    })
    .eq('id', memberId)
    .select('*')
    .single<DbMemberRow>();

  if (error) throw new Error(error.message);

  await client
    .from('reminders')
    .update({
      member_name: trimmedName,
      member_phone: normalizePhone(input.phone),
    })
    .eq('member_id', memberId);

  return mapMember(data);
}

export async function removeFamilyMember(memberId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');
  const { error } = await client.from('family_members').delete().eq('id', memberId);
  if (error) throw new Error(error.message);
}

export async function upsertReminderRow(
  userId: string,
  input: Omit<Reminder, 'id'> & { id?: string },
): Promise<Reminder> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');

  const payload = {
    user_id: userId,
    member_id: input.memberId || null,
    member_name: input.memberName,
    member_phone: normalizePhone(input.memberPhone),
    title: input.title,
    message_en: input.messageEn,
    message_ta: input.messageTa,
    category: input.category,
    date: input.date,
    time: input.time,
    repeat: input.repeat,
    language: input.language,
    status: input.status,
    last_triggered_key: input.lastTriggeredKey || null,
    completed_at: input.completedAt || null,
  };

  if (input.id) {
    const { data, error } = await client
      .from('reminders')
      .update(payload)
      .eq('id', input.id)
      .select('*')
      .single<DbReminderRow>();

    if (error && error.message.includes('reminders_category_check')) {
      const retry = await client
        .from('reminders')
        .update({ ...payload, category: 'daily' })
        .eq('id', input.id)
        .select('*')
        .single<DbReminderRow>();
      if (retry.error) throw new Error(retry.error.message);
      saveCustomCategoryEntry(retry.data.id, input.category);
      return { ...mapReminder(retry.data), category: input.category };
    }

    if (error) throw new Error(error.message);
    return mapReminder(data);
  }

  const { data, error } = await client
    .from('reminders')
    .insert(payload)
    .select('*')
    .single<DbReminderRow>();

  if (error && error.message.includes('reminders_category_check')) {
    const retry = await client
      .from('reminders')
      .insert({ ...payload, category: 'daily' })
      .select('*')
      .single<DbReminderRow>();
    if (retry.error) throw new Error(retry.error.message);
    saveCustomCategoryEntry(retry.data.id, input.category);
    return { ...mapReminder(retry.data), category: input.category };
  }

  if (error) throw new Error(error.message);
  return mapReminder(data);
}

export async function patchReminderRow(
  reminderId: string,
  patch: Partial<{
    status: Reminder['status'];
    date: string;
    time: string;
    lastTriggeredKey: string | null;
    completedAt: string | null;
  }>,
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');

  const dbPatch: Record<string, unknown> = {};
  if (patch.status !== undefined) dbPatch.status = patch.status;
  if (patch.date !== undefined) dbPatch.date = patch.date;
  if (patch.time !== undefined) dbPatch.time = patch.time;
  if (patch.lastTriggeredKey !== undefined) dbPatch.last_triggered_key = patch.lastTriggeredKey;
  if (patch.completedAt !== undefined) dbPatch.completed_at = patch.completedAt;

  const { error } = await client.from('reminders').update(dbPatch).eq('id', reminderId);
  if (error) throw new Error(error.message);
}

export async function deleteReminderRow(reminderId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');
  const { error } = await client.from('reminders').delete().eq('id', reminderId);
  if (error) throw new Error(error.message);
}

export async function saveUserSettings(userId: string, settings: AppSettings): Promise<void> {
  saveLocalRingtone(settings.ringtone);
  saveLocalVoice(settings.preferredVoice);
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');

  const basePayload = {
    user_id: userId,
    default_language: settings.defaultLanguage,
    full_screen_call_alerts: settings.fullScreenCallAlerts,
    missed_reminder_alerts: settings.missedReminderAlerts,
    speaking_speed: settings.speakingSpeed,
    auto_speakerphone: settings.autoSpeakerphone,
    updated_at: new Date().toISOString(),
  };

  const { error } = await client
    .from('user_settings')
    .upsert({ ...basePayload, ringtone: settings.ringtone }, { onConflict: 'user_id' });

  if (error && error.message.toLowerCase().includes('ringtone')) {
    const retry = await client.from('user_settings').upsert(basePayload, { onConflict: 'user_id' });
    if (retry.error) throw new Error(retry.error.message);
    return;
  }

  if (error) throw new Error(error.message);
}

export async function insertCallLogRow(
  targetUserId: string,
  entry: Omit<CallLogEntry, 'id' | 'timestamp'>,
): Promise<CallLogEntry> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');

  const baseRow = {
    user_id: targetUserId,
    reminder_id: entry.reminderId || null,
    title: entry.title,
    member_name: entry.memberName,
    language: entry.language,
    outcome: entry.outcome,
    duration_seconds: entry.durationSeconds,
  };

  const { data, error } = await client
    .from('call_logs')
    .insert({
      ...baseRow,
      summary: entry.summary || '',
      confirmed_done: Boolean(entry.confirmedDone),
    })
    .select('*')
    .single<DbCallLogRow>();

  if (error && (error.message.includes('summary') || error.message.includes('confirmed_done'))) {
    const retry = await client
      .from('call_logs')
      .insert(baseRow)
      .select('*')
      .single<DbCallLogRow>();
    if (retry.error) throw new Error(retry.error.message);
    return {
      ...mapCallLog(retry.data),
      summary: entry.summary,
      confirmedDone: entry.confirmedDone,
    };
  }

  if (error) throw new Error(error.message);
  return mapCallLog(data);
}
