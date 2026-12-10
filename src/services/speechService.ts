import { getLanguageOption, GROQ_FEMALE_VOICES } from '../data/categories';
import { VoiceLanguage } from '../types';
import { setNativeAndroidSpeakerphone } from './androidBridge';
import { fetchHumanTtsAudioUrl } from './groqVoiceService';

export interface SpeechResult {
  supported: boolean;
  hasNativeVoice: boolean;
  usedNeuralOrpheus?: boolean;
  usedEnglishFallback?: boolean;
  voiceName?: string;
  groqTermsUrl?: string;
}

const MALE_VOICE_KEYWORDS = [
  'male',
  'david',
  'mark',
  'george',
  'ryan',
  'guy',
  'christopher',
  'eric',
  'steffan',
  'andrew',
  'brian',
  'ravi',
  'prabhat',
  'valluvar',
  'daniel',
  'alex',
  'fred',
  'reed',
  'rocko',
  'grandpa',
  'leo',
  'dan',
  'zac',
];

const FEMALE_VOICE_KEYWORDS = [
  'female',
  'zira',
  'hazel',
  'susan',
  'jenny',
  'aria',
  'michelle',
  'ava',
  'emma',
  'sonia',
  'libby',
  'neerja',
  'heera',
  'pallavi',
  'swara',
  'shruti',
  'sobhana',
  'kanya',
  'lekha',
  'veena',
  'samantha',
  'victoria',
  'karen',
  'moira',
  'tessa',
  'katy',
  'flo',
  'shelley',
  'sandy',
  'grandma',
];

function isMaleVoice(voice: SpeechSynthesisVoice): boolean {
  const n = voice.name.toLowerCase();
  return MALE_VOICE_KEYWORDS.some((kw) => new RegExp(`\\b${kw}\\b`, 'i').test(n));
}

function isFemaleVoice(voice: SpeechSynthesisVoice): boolean {
  const n = voice.name.toLowerCase();
  if (isMaleVoice(voice)) return false;
  return FEMALE_VOICE_KEYWORDS.some((kw) => new RegExp(`\\b${kw}\\b`, 'i').test(n));
}

class SpeechService {
  private cachedVoices: SpeechSynthesisVoice[] = [];
  private activeAudio: HTMLAudioElement | null = null;
  private activeObjectUrl: string | null = null;
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private communicationStream: MediaStream | null = null;
  private externalMicActive = false;
  private keepAliveTimer: number | null = null;
  private speakTimer: number | null = null;
  private watchdogTimer: number | null = null;
  private currentPlaybackToken = 0;
  private orpheusDisabled = false;
  private preferredVoiceName = 'auto-female';

  constructor() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.loadVoices();
      window.speechSynthesis.addEventListener?.('voiceschanged', () => {
        this.loadVoices();
      });
    }
  }

  setPreferredVoice(voiceName?: string): void {
    const next = voiceName || 'auto-female';
    if (next !== this.preferredVoiceName || next.startsWith('groq:')) {
      this.orpheusDisabled = false;
    }
    this.preferredVoiceName = next;
  }

  private loadVoices(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const list = window.speechSynthesis.getVoices();
    if (list.length > 0) {
      this.cachedVoices = list;
    }
  }

  private async ensureVoicesLoaded(): Promise<SpeechSynthesisVoice[]> {
    this.loadVoices();
    if (this.cachedVoices.length > 0) return this.cachedVoices;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];

    await new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        this.loadVoices();
        resolve();
      };
      const onVoices = () => {
        window.speechSynthesis.removeEventListener?.('voiceschanged', onVoices);
        finish();
      };
      window.speechSynthesis.addEventListener?.('voiceschanged', onVoices);
      window.setTimeout(finish, 450);
    });

    return this.cachedVoices;
  }

  getVoices(): SpeechSynthesisVoice[] {
    if (this.cachedVoices.length === 0) {
      this.loadVoices();
    }
    return this.cachedVoices;
  }

  /**
   * Returns female English / Indian voices suitable for CareConnect.
   */
  getFemaleVoices(): SpeechSynthesisVoice[] {
    const all = this.getVoices();
    const nonMale = all.filter((v) => !isMaleVoice(v));
    const femaleOnly = nonMale.filter((v) => isFemaleVoice(v) || v.lang.toLowerCase().startsWith('en'));
    return femaleOnly.length > 0 ? femaleOnly : nonMale;
  }

  hasVoiceForLanguage(lang: VoiceLanguage): boolean {
    const voices = this.getVoices();
    return voices.some((v) => v.lang.toLowerCase().startsWith(lang));
  }

  private scoreFemaleVoice(voice: SpeechSynthesisVoice, targetBcp47: string): number {
    let score = 0;
    const name = voice.name.toLowerCase();
    const lang = voice.lang.toLowerCase();
    if (isMaleVoice(voice)) score -= 500;
    if (isFemaleVoice(voice)) score += 200;
    if (lang === targetBcp47) score += 35;
    if (lang === 'en-in') score += 30;
    if (lang.startsWith('en')) score += 15;
    if (name.includes('natural')) score += 50;
    if (name.includes('neural')) score += 45;
    if (name.includes('online')) score += 40;
    if (name.includes('google')) score += 30;
    if (
      name.includes('neerja') ||
      name.includes('heera') ||
      name.includes('zira') ||
      name.includes('aria') ||
      name.includes('jenny') ||
      name.includes('pallavi') ||
      name.includes('swara')
    ) {
      score += 35;
    }
    if (voice.localService === false) score += 10;
    return score;
  }

  private pickVoice(
    lang: VoiceLanguage,
    voices: SpeechSynthesisVoice[],
    text = '',
  ): SpeechSynthesisVoice | undefined {
    const hasNativeScript = /[^\x00-\x7F]/.test(text);
    const effectiveLang = hasNativeScript ? lang : 'en';
    const targetBcp47 = hasNativeScript ? getLanguageOption(lang).speechLang.toLowerCase() : 'en-in';

    // If user explicitly picked a device female voice in Settings, use it (unless native script requires another)
    if (
      !hasNativeScript &&
      this.preferredVoiceName &&
      this.preferredVoiceName !== 'auto-female' &&
      !this.preferredVoiceName.startsWith('groq:')
    ) {
      const explicit = voices.find((v) => v.name === this.preferredVoiceName && !isMaleVoice(v));
      if (explicit) return explicit;
    }

    const langMatches = voices.filter(
      (v) =>
        v.lang.toLowerCase() === targetBcp47 ||
        v.lang.toLowerCase().startsWith(`${effectiveLang}-`) ||
        v.lang.toLowerCase().startsWith(effectiveLang),
    );

    // Filter out male voices whenever any non-male voice exists
    const nonMaleLang = langMatches.filter((v) => !isMaleVoice(v));
    const pool =
      nonMaleLang.length > 0
        ? nonMaleLang
        : langMatches.length > 0
          ? langMatches
          : voices.filter((v) => !isMaleVoice(v));

    const candidates = pool.length > 0 ? [...pool] : [...voices];
    if (candidates.length === 0) return undefined;

    candidates.sort(
      (a, b) => this.scoreFemaleVoice(b, targetBcp47) - this.scoreFemaleVoice(a, targetBcp47),
    );
    return candidates[0];
  }

  isPlayingDirectAudio(): boolean {
    return Boolean(this.activeAudio && !this.activeAudio.paused);
  }

  private releaseCommunicationStream(): void {
    if (this.communicationStream) {
      try {
        this.communicationStream.getTracks().forEach((track) => track.stop());
      } catch {
        // Ignore
      }
      this.communicationStream = null;
    }
  }

  setExternalMicActive(active: boolean): void {
    this.externalMicActive = active;
    if (active) {
      this.releaseCommunicationStream();
    }
  }

  async setEarpieceMode(enabled: boolean): Promise<void> {
    setNativeAndroidSpeakerphone(!enabled);
    if (enabled) {
      if (
        !this.externalMicActive &&
        !this.communicationStream &&
        typeof navigator !== 'undefined' &&
        navigator.mediaDevices?.getUserMedia
      ) {
        try {
          // Requesting voice-call mic constraints prompts Android/iOS browsers to enter MODE_IN_COMMUNICATION (earpiece routing).
          this.communicationStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
            video: false,
          });
        } catch {
          // Permission denied or unsupported; continue with audio playback
        }
      }
      if (this.activeAudio) {
        this.activeAudio.volume = 0.72;
        await this.tryRouteOutput(this.activeAudio, true);
      }
    } else {
      if (!this.externalMicActive) {
        this.releaseCommunicationStream();
      }
      if (this.activeAudio) {
        this.activeAudio.volume = 1.0;
        await this.tryRouteOutput(this.activeAudio, false);
      }
    }
  }

  private async tryRouteOutput(audio: HTMLAudioElement, preferEarpiece: boolean): Promise<void> {
    const sinkCapable = audio as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
    if (typeof sinkCapable.setSinkId !== 'function' || !navigator.mediaDevices?.enumerateDevices) {
      return;
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const outputs = devices.filter((d) => d.kind === 'audiooutput');
      if (preferEarpiece) {
        const earpiece =
          outputs.find((d) => /earpiece|handset|receiver|communications/i.test(d.label)) ||
          outputs.find((d) => d.deviceId === 'communications');
        if (earpiece) {
          await sinkCapable.setSinkId(earpiece.deviceId);
        }
      } else {
        const speaker =
          outputs.find((d) => /speaker/i.test(d.label)) ||
          outputs.find((d) => d.deviceId === 'default');
        if (speaker) {
          await sinkCapable.setSinkId(speaker.deviceId);
        }
      }
    } catch {
      // Browser restricts sink switching
    }
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    try {
      // Unlock HTMLAudio playback during user Accept Call gesture for iOS/Android async TTS playback
      const silentAudio = new Audio(
        'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA',
      );
      silentAudio.volume = 0.01;
      void silentAudio.play().catch(() => undefined);
    } catch {
      // Ignore
    }
    if ('speechSynthesis' in window) {
      try {
        this.loadVoices();
        window.speechSynthesis.resume?.();
      } catch {
        // Ignore unlock errors
      }
    }
  }

  private clearKeepAlive(): void {
    if (this.keepAliveTimer !== null) {
      window.clearInterval(this.keepAliveTimer);
      this.keepAliveTimer = null;
    }
  }

  private clearWatchdog(): void {
    if (this.watchdogTimer !== null) {
      window.clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  stop(): void {
    this.currentPlaybackToken += 1;
    this.clearKeepAlive();
    this.clearWatchdog();
    this.releaseCommunicationStream();
    if (this.speakTimer !== null) {
      window.clearTimeout(this.speakTimer);
      this.speakTimer = null;
    }
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.src = '';
      } catch {
        // Ignore
      }
      this.activeAudio = null;
    }
    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
    this.activeUtterance = null;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors
      }
    }
  }

  async speakHumanVoice(params: {
    text: string;
    englishFallbackText?: string;
    language: VoiceLanguage;
    speed: 'calm' | 'normal';
    loudspeaker: boolean;
    onStart?: () => void;
    onEnd?: () => void;
  }): Promise<SpeechResult> {
    const { text, englishFallbackText, language, speed, loudspeaker, onStart, onEnd } = params;
    this.stop();
    const token = this.currentPlaybackToken;
    const volume = loudspeaker ? 1.0 : 0.72;

    if (!text.trim()) {
      onEnd?.();
      return { supported: true, hasNativeVoice: this.hasVoiceForLanguage(language) };
    }

    await this.setEarpieceMode(!loudspeaker);
    if (token !== this.currentPlaybackToken) {
      return { supported: true, hasNativeVoice: true };
    }

    // Attempt Groq Orpheus realistic female voices for auto-female (English) or explicit groq:<name>
    const isExplicitGroq = this.preferredVoiceName.startsWith('groq:');
    const groqMatch =
      (isExplicitGroq
        ? GROQ_FEMALE_VOICES.find((v) => v.id === this.preferredVoiceName)
        : undefined) || GROQ_FEMALE_VOICES.find((v) => v.voiceName === 'hannah');
    const hasNativeScript = /[^\x00-\x7F]/.test(text);
    const shouldUseGroq =
      !this.orpheusDisabled &&
      !hasNativeScript &&
      (isExplicitGroq || (this.preferredVoiceName === 'auto-female' && language === 'en'));

    let groqTermsUrl: string | undefined;
    if (shouldUseGroq && groqMatch) {
      const result = await fetchHumanTtsAudioUrl(text, groqMatch.voiceName);
      if (token !== this.currentPlaybackToken) {
        if (result.url) URL.revokeObjectURL(result.url);
        return { supported: true, hasNativeVoice: true };
      }
      if (!result.url) {
        if (result.termsUrl) {
          groqTermsUrl = result.termsUrl;
        }
        if (result.unavailable) {
          this.orpheusDisabled = true;
        }
      } else {
        try {
          const audio = new Audio(result.url);
          audio.volume = volume;
          audio.playbackRate = speed === 'calm' ? 0.95 : 1.02;
          await this.tryRouteOutput(audio, !loudspeaker);
          this.activeAudio = audio;
          this.activeObjectUrl = result.url;

          let audioFinished = false;
          const finishAudio = () => {
            if (audioFinished) return;
            audioFinished = true;
            this.clearWatchdog();
            if (token === this.currentPlaybackToken) {
              this.stop();
              onEnd?.();
            }
          };

          audio.onloadedmetadata = () => {
            if (token === this.currentPlaybackToken && Number.isFinite(audio.duration) && audio.duration > 0) {
              this.clearWatchdog();
              this.watchdogTimer = window.setTimeout(
                finishAudio,
                Math.ceil((audio.duration / audio.playbackRate) * 1000) + 3500,
              );
            }
          };
          audio.onended = finishAudio;
          audio.onerror = finishAudio;
          this.watchdogTimer = window.setTimeout(finishAudio, 20000);

          onStart?.();
          await audio.play();
          const prettyName = groqMatch.voiceName.charAt(0).toUpperCase() + groqMatch.voiceName.slice(1);
          return {
            supported: true,
            hasNativeVoice: true,
            usedNeuralOrpheus: true,
            voiceName: `Groq AI Female (${prettyName})`,
          };
        } catch {
          this.clearWatchdog();
          this.activeAudio = null;
          this.activeObjectUrl = null;
          URL.revokeObjectURL(result.url);
        }
      }
    }

    const fallbackRes = await this.speakTextInternal({
      text,
      englishFallbackText,
      language,
      speed,
      volume,
      token,
      onStart,
      onEnd,
    });
    return {
      ...fallbackRes,
      groqTermsUrl,
    };
  }

  private async speakTextInternal(params: {
    text: string;
    englishFallbackText?: string;
    language: VoiceLanguage;
    speed: 'calm' | 'normal';
    volume: number;
    token: number;
    onStart?: () => void;
    onEnd?: () => void;
  }): Promise<SpeechResult> {
    const { text, englishFallbackText, language, speed, volume, token, onStart, onEnd } = params;

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onEnd?.();
      return { supported: false, hasNativeVoice: false };
    }

    const voices = await this.ensureVoicesLoaded();
    if (token !== this.currentPlaybackToken) {
      return { supported: true, hasNativeVoice: true };
    }

    const opt = getLanguageOption(language);
    const hasNativeScript = /[^\x00-\x7F]/.test(text);
    let matchedVoice = this.pickVoice(language, voices, text);
    let spokenText = text;
    let usedEnglishFallback = false;
    const hasNative = hasNativeScript ? Boolean(matchedVoice) : true;

    if (hasNativeScript && !matchedVoice && language !== 'en' && englishFallbackText?.trim()) {
      spokenText = englishFallbackText.trim();
      matchedVoice = this.pickVoice('en', voices, spokenText);
      usedEnglishFallback = true;
    }

    const utterance = new SpeechSynthesisUtterance(spokenText);
    this.activeUtterance = utterance;

    utterance.lang = usedEnglishFallback
      ? matchedVoice?.lang || 'en-IN'
      : hasNativeScript
        ? matchedVoice?.lang || opt.speechLang
        : matchedVoice?.lang || 'en-IN';
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }

    utterance.rate = speed === 'calm' ? 0.92 : 1.0;
    utterance.pitch = isFemaleVoice(matchedVoice || ({ name: '' } as SpeechSynthesisVoice)) ? 1.02 : 1.12;
    utterance.volume = Math.max(0.2, Math.min(1.0, volume));

    let ended = false;
    const finish = () => {
      if (ended) return;
      ended = true;
      this.clearKeepAlive();
      this.clearWatchdog();
      this.releaseCommunicationStream();
      if (this.activeUtterance === utterance) {
        this.activeUtterance = null;
      }
      if (token === this.currentPlaybackToken) {
        onEnd?.();
      }
    };

    utterance.onstart = () => {
      if (token === this.currentPlaybackToken) {
        onStart?.();
      }
    };
    utterance.onend = finish;
    utterance.onerror = finish;

    // Wait 140ms after cancel() in stop() so Chrome never overlaps two voices
    this.speakTimer = window.setTimeout(() => {
      if (token !== this.currentPlaybackToken) return;
      try {
        window.speechSynthesis.resume?.();
        window.speechSynthesis.speak(utterance);
        onStart?.();
        const startedAt = Date.now();
        const maxMs = Math.max(12000, spokenText.length * 140 + 3500);
        this.clearWatchdog();
        this.watchdogTimer = window.setTimeout(finish, maxMs);
        this.clearKeepAlive();
        this.keepAliveTimer = window.setInterval(() => {
          if (token !== this.currentPlaybackToken) {
            this.clearKeepAlive();
            return;
          }
          if (window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
          }
          if (
            Date.now() - startedAt > 1800 &&
            !window.speechSynthesis.speaking &&
            !window.speechSynthesis.pending
          ) {
            finish();
          }
        }, 1500);
      } catch {
        finish();
      }
    }, 140);

    return {
      supported: true,
      hasNativeVoice: hasNative,
      usedEnglishFallback,
      voiceName: matchedVoice?.name,
    };
  }

  speakText(params: {
    text: string;
    englishFallbackText?: string;
    language: VoiceLanguage;
    speed: 'calm' | 'normal';
    volume?: number;
    muted?: boolean;
    onStart?: () => void;
    onEnd?: () => void;
  }): Promise<SpeechResult> {
    const { text, englishFallbackText, language, speed, volume = 1.0, muted, onStart, onEnd } =
      params;
    this.stop();
    const token = this.currentPlaybackToken;
    if (muted || !text.trim()) {
      onEnd?.();
      return Promise.resolve({
        supported: true,
        hasNativeVoice: this.hasVoiceForLanguage(language),
      });
    }
    return this.speakTextInternal({
      text,
      englishFallbackText,
      language,
      speed,
      volume,
      token,
      onStart,
      onEnd,
    });
  }

  speak(params: {
    textTa: string;
    textEn: string;
    language: VoiceLanguage;
    speed: 'calm' | 'normal';
    muted?: boolean;
    onStart?: () => void;
    onEnd?: () => void;
  }): Promise<SpeechResult> {
    const { textTa, textEn, language, speed, muted, onStart, onEnd } = params;
    const chosenText = language === 'en' ? textEn || textTa : textTa || textEn;
    return this.speakText({
      text: chosenText,
      englishFallbackText: textEn,
      language,
      speed,
      muted,
      onStart,
      onEnd,
    });
  }
}

export const speechService = new SpeechService();
