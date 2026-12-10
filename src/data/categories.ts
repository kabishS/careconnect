import {
  AppSettings,
  BuiltInCategory,
  ReminderCategory,
  RingtoneId,
  VoiceLanguage,
} from '../types';

export interface RingtoneOption {
  id: RingtoneId;
  label: string;
  description: string;
  icon: string;
}

export const RINGTONE_OPTIONS: RingtoneOption[] = [
  {
    id: 'marimba',
    label: 'Care Chime',
    description: 'Warm WhatsApp-style marimba melody',
    icon: 'music_note',
  },
  {
    id: 'temple_bell',
    label: 'Calm Temple Bell',
    description: 'Soft resonant bell tones for elders',
    icon: 'notifications_active',
  },
  {
    id: 'soft_piano',
    label: 'Soft Piano',
    description: 'Gentle soothing piano arpeggio',
    icon: 'piano',
  },
  {
    id: 'morning_flute',
    label: 'Morning Breeze',
    description: 'Light airy chime cadence',
    icon: 'air',
  },
  {
    id: 'urgent_pulse',
    label: 'Clear High Alert',
    description: 'Louder brisk double-ring pattern',
    icon: 'ring_volume',
  },
];

export interface LanguageOption {
  code: VoiceLanguage;
  label: string;
  nativeLabel: string;
  shortLabel: string;
  speechLang: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  {
    code: 'en',
    label: 'English',
    nativeLabel: 'English',
    shortLabel: 'English',
    speechLang: 'en-IN',
  },
  {
    code: 'ta',
    label: 'Tanglish',
    nativeLabel: 'Tamil + English',
    shortLabel: 'Tanglish',
    speechLang: 'en-IN',
  },
  {
    code: 'hi',
    label: 'Hinglish',
    nativeLabel: 'Hindi + English',
    shortLabel: 'Hinglish',
    speechLang: 'en-IN',
  },
  {
    code: 'te',
    label: 'Tenglish',
    nativeLabel: 'Telugu + English',
    shortLabel: 'Tenglish',
    speechLang: 'en-IN',
  },
  {
    code: 'ml',
    label: 'Manglish',
    nativeLabel: 'Malayalam + English',
    shortLabel: 'Manglish',
    speechLang: 'en-IN',
  },
];

export function getLanguageOption(code: VoiceLanguage): LanguageOption {
  return LANGUAGE_OPTIONS.find((l) => l.code === code) || LANGUAGE_OPTIONS[0];
}

const IST_OFFSET_MS = 330 * 60 * 1000;

export function getTodayDateStr(): string {
  const d = new Date(Date.now() + IST_OFFSET_MS);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getYesterdayDateStr(): string {
  const d = new Date(Date.now() + IST_OFFSET_MS - 24 * 60 * 60 * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export interface GroqVoiceOption {
  id: string;
  voiceName: 'autumn' | 'diana' | 'hannah';
  label: string;
  description: string;
}

export const GROQ_FEMALE_VOICES: GroqVoiceOption[] = [
  {
    id: 'groq:hannah',
    voiceName: 'hannah',
    label: 'Hannah (Groq AI Female — Warm & Gentle)',
    description: 'Warm, caring family tone',
  },
  {
    id: 'groq:autumn',
    voiceName: 'autumn',
    label: 'Autumn (Groq AI Female — Calm & Soothing)',
    description: 'Soft, relaxed elder-care voice',
  },
  {
    id: 'groq:diana',
    voiceName: 'diana',
    label: 'Diana (Groq AI Female — Clear & Bright)',
    description: 'Crisp and friendly pronunciation',
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  defaultLanguage: 'en',
  fullScreenCallAlerts: true,
  missedReminderAlerts: true,
  speakingSpeed: 'calm',
  autoSpeakerphone: false,
  ringtone: 'marimba',
  preferredVoice: 'auto-female',
};

export interface CategoryMeta {
  label: string;
  icon: string;
  defaultTitle: string;
  buildMessageEn: (shortName: string) => string;
  buildMessageTa: (shortName: string) => string;
  buildMessageByLang: (lang: VoiceLanguage, shortName: string) => string;
}

export const CATEGORY_META: Record<BuiltInCategory, CategoryMeta> = {
  medicine: {
    label: 'Medicine',
    icon: 'medication',
    defaultTitle: 'Scheduled Medicine',
    buildMessageEn: (name) =>
      `Hi ${name}, please take your scheduled medicine tablet with a full glass of water.`,
    buildMessageTa: (name) =>
      `Vanakkam ${name}, ippo unga medicine tablet-a oru glass thanniyoda eduthukkonga.`,
    buildMessageByLang: (lang, name) => {
      switch (lang) {
        case 'ta':
          return `Vanakkam ${name}, ippo unga medicine tablet-a oru glass thanniyoda eduthukkonga.`;
        case 'hi':
          return `Namaste ${name}, abhi apni medicine tablet ek glass paani ke saath le lijiye.`;
        case 'te':
          return `Namaskaram ${name}, ippudu mee medicine tablet-ni oka glass neellatho vesukondi.`;
        case 'ml':
          return `Namaskaram ${name}, ippo ningalude medicine tablet oru glass vellathodu koodi kazhikkoo.`;
        default:
          return `Hi ${name}, please take your scheduled medicine tablet with a full glass of water.`;
      }
    },
  },
  water: {
    label: 'Water Intake',
    icon: 'water_drop',
    defaultTitle: 'Hydration Break',
    buildMessageEn: (name) =>
      `Hi ${name}, gentle reminder to drink a full glass of water and stay hydrated.`,
    buildMessageTa: (name) =>
      `Hi ${name}, ippo oru glass nalla thanni kudichittu fresh-a irunga.`,
    buildMessageByLang: (lang, name) => {
      switch (lang) {
        case 'ta':
          return `Hi ${name}, ippo oru glass nalla thanni kudichittu fresh-a irunga.`;
        case 'hi':
          return `Hi ${name}, abhi ek glass paani pee lijiye aur hydrated rahiye.`;
        case 'te':
          return `Hi ${name}, ippudu oka glass neellu taagi healthy-ga undandi.`;
        case 'ml':
          return `Hi ${name}, ippo oru glass vellam kudichittu fresh aayirikkoo.`;
        default:
          return `Hi ${name}, gentle reminder to drink a full glass of water and stay hydrated.`;
      }
    },
  },
  homework: {
    label: 'Homework',
    icon: 'menu_book',
    defaultTitle: 'Study & Homework',
    buildMessageEn: (name) =>
      `Hi ${name}, it is study time! Please complete your homework before taking a break.`,
    buildMessageTa: (name) =>
      `Hi ${name}, padikura time aayiduchu! Break edukuradhukku munnadi unga homework-a mudichidunga.`,
    buildMessageByLang: (lang, name) => {
      switch (lang) {
        case 'ta':
          return `Hi ${name}, padikura time aayiduchu! Break edukuradhukku munnadi unga homework-a mudichidunga.`;
        case 'hi':
          return `Hi ${name}, abhi padhai ka time ho gaya hai! Break se pehle apna homework complete kar lo.`;
        case 'te':
          return `Hi ${name}, chaduvukune time ayindi! Break teesukone mundu mee homework complete cheyandi.`;
        case 'ml':
          return `Hi ${name}, padikkanulla samayam aayi! Break edukkunna munne homework complete cheyyoo.`;
        default:
          return `Hi ${name}, it is study time! Please complete your homework before taking a break.`;
      }
    },
  },
  daily: {
    label: 'Daily Activities',
    icon: 'directions_walk',
    defaultTitle: 'Daily Activity',
    buildMessageEn: (name) =>
      `Hi ${name}, time for your daily walk and light stretching to feel fresh and active.`,
    buildMessageTa: (name) =>
      `Hi ${name}, daily walking pogavum konjam light exercise pannavum neram aayiduchu.`,
    buildMessageByLang: (lang, name) => {
      switch (lang) {
        case 'ta':
          return `Hi ${name}, daily walking pogavum konjam light exercise pannavum neram aayiduchu.`;
        case 'hi':
          return `Hi ${name}, ab aapki daily walk aur halki stretching ka time ho gaya hai.`;
        case 'te':
          return `Hi ${name}, mee daily walk mariyu light stretching chese time ayindi.`;
        case 'ml':
          return `Hi ${name}, ningalude daily walk-inum cheriya exercise-inum samayam aayi.`;
        default:
          return `Hi ${name}, time for your daily walk and light stretching to feel fresh and active.`;
      }
    },
  },
};

const CUSTOM_CATEGORIES_KEY = 'careconnect_custom_categories_v1';

export function loadCustomCategories(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_CATEGORIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

export function saveCustomCategories(list: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CUSTOM_CATEGORIES_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage errors
  }
}

function guessIconForCategory(name: string): string {
  const lower = name.toLowerCase();
  if (/eat|food|meal|lunch|dinner|breakfast|snack|tiffin|cook/.test(lower)) return 'restaurant';
  if (/work|job|office|task|clean|chore|meeting/.test(lower)) return 'task_alt';
  if (/sleep|bed|nap|rest/.test(lower)) return 'bedtime';
  if (/doctor|hospital|clinic|checkup|bp|sugar/.test(lower)) return 'medical_services';
  if (/pray|temple|pooja|meditat/.test(lower)) return 'self_improvement';
  if (/water|drink|juice|milk|tea|coffee/.test(lower)) return 'local_drink';
  if (/walk|run|gym|exercise|yoga/.test(lower)) return 'directions_walk';
  if (/study|read|book|class|school/.test(lower)) return 'menu_book';
  return 'label_important';
}

export function getCategoryMeta(category: ReminderCategory): CategoryMeta {
  if (category in CATEGORY_META) {
    return CATEGORY_META[category as BuiltInCategory];
  }
  const label = category.trim() || 'Custom Task';
  const icon = guessIconForCategory(label);

  return {
    label,
    icon,
    defaultTitle: label,
    buildMessageEn: (name) =>
      `Hi ${name}, gentle reminder to ${label.toLowerCase()} right now.`,
    buildMessageTa: (name) =>
      `Vanakkam ${name}, ippo ${label} panna vendiya neram aayiduchu. Marakkama pannidunga.`,
    buildMessageByLang: (lang, name) => {
      switch (lang) {
        case 'ta':
          return `Vanakkam ${name}, ippo ${label} panna vendiya neram aayiduchu. Marakkama pannidunga.`;
        case 'hi':
          return `Namaste ${name}, abhi ${label} karne ka time ho gaya hai. Please kar lijiye.`;
        case 'te':
          return `Namaskaram ${name}, ippudu ${label} chese time ayindi. Marchipokunda cheyandi.`;
        case 'ml':
          return `Namaskaram ${name}, ippo ${label} cheyyenda samayam aayi. Marakkathe cheyyoo.`;
        default:
          return `Hi ${name}, gentle reminder to ${label.toLowerCase()} right now.`;
      }
    },
  };
}
