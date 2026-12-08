import { AppSettings, ReminderCategory, RingtoneId, VoiceLanguage } from '../types';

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
  { code: 'en', label: 'English', nativeLabel: 'English', shortLabel: 'English', speechLang: 'en-IN' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்', shortLabel: 'Tamil', speechLang: 'ta-IN' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', shortLabel: 'Hindi', speechLang: 'hi-IN' },
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు', shortLabel: 'Telugu', speechLang: 'te-IN' },
  { code: 'ml', label: 'Malayalam', nativeLabel: 'മലയാളം', shortLabel: 'Malayalam', speechLang: 'ml-IN' },
];

export function getLanguageOption(code: VoiceLanguage): LanguageOption {
  return LANGUAGE_OPTIONS.find((l) => l.code === code) || LANGUAGE_OPTIONS[0];
}

export function getTodayDateStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getYesterdayDateStr(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const DEFAULT_SETTINGS: AppSettings = {
  defaultLanguage: 'en',
  fullScreenCallAlerts: true,
  missedReminderAlerts: true,
  speakingSpeed: 'calm',
  autoSpeakerphone: true,
  ringtone: 'marimba',
};

export const CATEGORY_META: Record<
  ReminderCategory,
  {
    label: string;
    icon: string;
    defaultTitle: string;
    buildMessageEn: (shortName: string) => string;
    buildMessageTa: (shortName: string) => string;
    buildMessageByLang: (lang: VoiceLanguage, shortName: string) => string;
  }
> = {
  medicine: {
    label: 'Medicine',
    icon: 'medication',
    defaultTitle: 'Scheduled Medicine',
    buildMessageEn: (name) =>
      `Hi ${name}, please take your scheduled medicine tablet with a full glass of water.`,
    buildMessageTa: (name) =>
      `${name}, உங்கள் நேரத்திற்கான மாத்திரையை ஒரு கிளாஸ் தண்ணீருடன் எடுத்துக் கொள்ளுங்கள்.`,
    buildMessageByLang: (lang, name) => {
      switch (lang) {
        case 'ta':
          return `${name}, உங்கள் நேரத்திற்கான மாத்திரையை ஒரு கிளாஸ் தண்ணீருடன் எடுத்துக் கொள்ளுங்கள்.`;
        case 'hi':
          return `${name}, कृपया समय पर अपनी दवा एक गिलास पानी के साथ ले लीजिए।`;
        case 'te':
          return `${name}, దయచేసి సమయానికి మీ మాత్రను ఒక గ్లాసు నీటితో వేసుకోండి.`;
        case 'ml':
          return `${name}, ദയവായി സമയത്തിന് നിങ്ങളുടെ ഗുളിക ഒരു ഗ്ലാസ് വെള്ളത്തോടൊപ്പം കഴിക്കൂ.`;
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
      `${name}, இப்போது ஒரு கிளாஸ் தண்ணீர் குடித்து உடலை நீரேற்றமாக வைத்துக் கொள்ளுங்கள்.`,
    buildMessageByLang: (lang, name) => {
      switch (lang) {
        case 'ta':
          return `${name}, இப்போது ஒரு கிளாஸ் தண்ணீர் குடித்து உடலை நீரேற்றமாக வைத்துக் கொள்ளுங்கள்.`;
        case 'hi':
          return `${name}, कृपया अब एक गिलास पानी पी लीजिए और स्वस्थ रहिए।`;
        case 'te':
          return `${name}, దయచేసి ఇప్పుడు ఒక గ్లాసు నీరు తాగి ఆరోగ్యంగా ఉండండి.`;
        case 'ml':
          return `${name}, ദയവായി ഇപ്പോൾ ഒരു ഗ്ലാസ് വെള്ളം കുടിക്കൂ.`;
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
      `${name}, படிக்கும் நேரம் வந்துவிட்டது! உன் வீட்டுப்பாடத்தை கவனமாக முடித்துவிடு.`,
    buildMessageByLang: (lang, name) => {
      switch (lang) {
        case 'ta':
          return `${name}, படிக்கும் நேரம் வந்துவிட்டது! உன் வீட்டுப்பாடத்தை கவனமாக முடித்துவிடு.`;
        case 'hi':
          return `${name}, पढ़ाई का समय हो गया है! कृपया अपना होमवर्क पूरा कर लीजिए।`;
        case 'te':
          return `${name}, చదువుకునే సమయం అయింది! దయచేసి మీ హోంవర్క్ పూర్తి చేయండి.`;
        case 'ml':
          return `${name}, പഠിക്കാനുള്ള സമയമായി! ദയവായി ഹോംവർക്ക് പൂർത്തിയാക്കൂ.`;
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
      `${name}, தினசரி நடைப்பயிற்சி மற்றும் லேசான உடற்பயிற்சி செய்ய வேண்டிய நேரம் இது.`,
    buildMessageByLang: (lang, name) => {
      switch (lang) {
        case 'ta':
          return `${name}, தினசரி நடைப்பயிற்சி மற்றும் லேசான உடற்பயிற்சி செய்ய வேண்டிய நேரம் இது.`;
        case 'hi':
          return `${name}, यह आपकी दैनिक सैर और हल्के व्यायाम का समय है।`;
        case 'te':
          return `${name}, మీ రోజువారీ నడక మరియు తేలికపాటి వ్యాయామం చేసే సమయం ఇది.`;
        case 'ml':
          return `${name}, നിങ്ങളുടെ ദിവസേനയുള്ള നടത്തത്തിനും ചെറിയ വ്യായാമത്തിനുമുള്ള സമയമാണിത്.`;
        default:
          return `Hi ${name}, time for your daily walk and light stretching to feel fresh and active.`;
      }
    },
  },
};
