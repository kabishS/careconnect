import { getLanguageOption } from '../data/categories';
import { VoiceLanguage } from '../types';

export interface SpeechResult {
  supported: boolean;
  hasNativeVoice: boolean;
}

class SpeechService {
  private cachedVoices: SpeechSynthesisVoice[] = [];

  constructor() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.loadVoices();
      window.speechSynthesis.addEventListener?.('voiceschanged', () => {
        this.loadVoices();
      });
    }
  }

  private loadVoices(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    this.cachedVoices = window.speechSynthesis.getVoices();
  }

  getVoices(): SpeechSynthesisVoice[] {
    if (this.cachedVoices.length === 0) {
      this.loadVoices();
    }
    return this.cachedVoices;
  }

  hasVoiceForLanguage(lang: VoiceLanguage): boolean {
    const voices = this.getVoices();
    return voices.some((v) => v.lang.toLowerCase().startsWith(lang));
  }

  private pickVoice(lang: VoiceLanguage): SpeechSynthesisVoice | undefined {
    const voices = this.getVoices();
    const targetBcp47 = getLanguageOption(lang).speechLang.toLowerCase();
    return (
      voices.find((v) => v.lang.toLowerCase() === targetBcp47) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(`${lang}-`)) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(lang))
    );
  }

  stop(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore cancel errors
    }
  }

  speakText(params: {
    text: string;
    language: VoiceLanguage;
    speed: 'calm' | 'normal';
    muted?: boolean;
    onStart?: () => void;
    onEnd?: () => void;
  }): SpeechResult {
    const { text, language, speed, muted, onStart, onEnd } = params;

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onEnd?.();
      return { supported: false, hasNativeVoice: false };
    }

    this.stop();
    if (muted || !text.trim()) {
      onEnd?.();
      return { supported: true, hasNativeVoice: this.hasVoiceForLanguage(language) };
    }

    const opt = getLanguageOption(language);
    const matchedVoice = this.pickVoice(language);
    const utterance = new SpeechSynthesisUtterance(text);

    utterance.lang = matchedVoice?.lang || opt.speechLang;
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }

    utterance.rate = speed === 'calm' ? 0.85 : 1.0;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    let ended = false;
    const finish = () => {
      if (ended) return;
      ended = true;
      onEnd?.();
    };

    utterance.onstart = () => onStart?.();
    utterance.onend = finish;
    utterance.onerror = finish;

    try {
      window.speechSynthesis.speak(utterance);
      onStart?.();
    } catch {
      finish();
    }

    return {
      supported: true,
      hasNativeVoice: Boolean(matchedVoice),
    };
  }

  speak(params: {
    textTa: string;
    textEn: string;
    language: VoiceLanguage;
    speed: 'calm' | 'normal';
    muted?: boolean;
    onStart?: () => void;
    onEnd?: () => void;
  }): SpeechResult {
    const { textTa, textEn, language, speed, muted, onStart, onEnd } = params;
    const chosenText = language === 'en' ? textEn || textTa : textTa || textEn;
    return this.speakText({
      text: chosenText,
      language,
      speed,
      muted,
      onStart,
      onEnd,
    });
  }
}

export const speechService = new SpeechService();
