import { getLanguageOption, GROQ_FEMALE_VOICES } from '../data/categories';
import { setNativeAndroidSpeakerphone } from './androidBridge';
import { fetchHumanTtsAudioUrl } from './groqVoiceService';

const MALE_VOICE_KEYWORDS = [
  'male', 'david', 'mark', 'george', 'ryan', 'guy', 'christopher', 'eric', 'steffan',
  'andrew', 'brian', 'ravi', 'prabhat', 'valluvar', 'daniel', 'alex', 'fred',
  'reed', 'rocko', 'grandpa', 'leo', 'dan', 'zac',
];

const FEMALE_VOICE_KEYWORDS = [
  'female', 'zira', 'hazel', 'susan', 'jenny', 'aria', 'michelle', 'ava', 'emma',
  'sonia', 'libby', 'neerja', 'heera', 'pallavi', 'swara', 'shruti', 'sobhana',
  'kanya', 'lekha', 'veena', 'samantha', 'victoria', 'karen', 'moira', 'tessa',
  'katy', 'flo', 'shelley', 'sandy', 'grandma',
];

function isMaleVoice(voice) {
  const n = voice.name.toLowerCase();
  return MALE_VOICE_KEYWORDS.some((kw) => new RegExp(`\\b${kw}\\b`, 'i').test(n));
}

function isFemaleVoice(voice) {
  const n = voice.name.toLowerCase();
  if (isMaleVoice(voice)) return false;
  return FEMALE_VOICE_KEYWORDS.some((kw) => new RegExp(`\\b${kw}\\b`, 'i').test(n));
}

class SpeechService {
  constructor() {
    this.cachedVoices = [];
    this.activeAudio = null;
    this.activeObjectUrl = null;
    this.activeUtterance = null;
    this.communicationStream = null;
    this.externalMicActive = false;
    this.keepAliveTimer = null;
    this.speakTimer = null;
    this.watchdogTimer = null;
    this.currentPlaybackToken = 0;
    this.orpheusDisabled = false;
    this.preferredVoiceName = 'auto-female';

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.loadVoices();
      window.speechSynthesis.addEventListener?.('voiceschanged', () => {
        this.loadVoices();
      });
    }
  }

  setPreferredVoice(voiceName) {
    const next = voiceName || 'auto-female';
    if (next !== this.preferredVoiceName || next.startsWith('groq:')) {
      this.orpheusDisabled = false;
    }
    this.preferredVoiceName = next;
  }

  loadVoices() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const list = window.speechSynthesis.getVoices();
    if (list.length > 0) {
      this.cachedVoices = list;
    }
  }

  async ensureVoicesLoaded() {
    this.loadVoices();
    if (this.cachedVoices.length > 0) return this.cachedVoices;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];

    await new Promise((resolve) => {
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

  getVoices() {
    if (this.cachedVoices.length === 0) {
      this.loadVoices();
    }
    return this.cachedVoices;
  }

  getFemaleVoices() {
    const all = this.getVoices();
    const nonMale = all.filter((v) => !isMaleVoice(v));
    const femaleOnly = nonMale.filter((v) => isFemaleVoice(v) || v.lang.toLowerCase().startsWith('en'));
    return femaleOnly.length > 0 ? femaleOnly : nonMale;
  }

  hasVoiceForLanguage(lang) {
    const voices = this.getVoices();
    return voices.some((v) => v.lang.toLowerCase().startsWith(lang));
  }

  scoreFemaleVoice(voice, targetBcp47) {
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

  pickVoice(lang, voices, text = '') {
    const hasNativeScript = /[^\x00-\x7F]/.test(text);
    const effectiveLang = hasNativeScript ? lang : 'en';
    const targetBcp47 = hasNativeScript ? getLanguageOption(lang).speechLang.toLowerCase() : 'en-in';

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

  isPlayingDirectAudio() {
    return Boolean(this.activeAudio && !this.activeAudio.paused);
  }

  releaseCommunicationStream() {
    if (this.communicationStream) {
      try {
        this.communicationStream.getTracks().forEach((track) => track.stop());
      } catch {
        // Ignore
      }
      this.communicationStream = null;
    }
  }

  setExternalMicActive(active) {
    this.externalMicActive = active;
    if (active) {
      this.releaseCommunicationStream();
    }
  }

  async setEarpieceMode(enabled) {
    setNativeAndroidSpeakerphone(!enabled);
    if (enabled) {
      if (
        !this.externalMicActive &&
        !this.communicationStream &&
        typeof navigator !== 'undefined' &&
        navigator.mediaDevices?.getUserMedia
      ) {
        try {
          this.communicationStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
            video: false,
          });
        } catch {
          // Permission denied or unsupported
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

  async tryRouteOutput(audio, preferEarpiece) {
    if (typeof audio.setSinkId !== 'function' || !navigator.mediaDevices?.enumerateDevices) {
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
          await audio.setSinkId(earpiece.deviceId);
        }
      } else {
        const speaker =
          outputs.find((d) => /speaker/i.test(d.label)) ||
          outputs.find((d) => d.deviceId === 'default');
        if (speaker) {
          await audio.setSinkId(speaker.deviceId);
        }
      }
    } catch {
      // Browser restricts sink switching
    }
  }

  unlock() {
    if (typeof window === 'undefined') return;
    try {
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
        // Ignore
      }
    }
  }

  clearKeepAlive() {
    if (this.keepAliveTimer !== null) {
      window.clearInterval(this.keepAliveTimer);
      this.keepAliveTimer = null;
    }
  }

  clearWatchdog() {
    if (this.watchdogTimer !== null) {
      window.clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  stop() {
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
        // Ignore
      }
    }
  }

  async speakHumanVoice({
    text,
    englishFallbackText,
    language,
    speed,
    loudspeaker,
    onStart,
    onEnd,
  }) {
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

    let groqTermsUrl;
    if (shouldUseGroq && groqMatch) {
      const result = await fetchHumanTtsAudioUrl(text, groqMatch.voiceName);
      if (token !== this.currentPlaybackToken) {
        if (result.url) URL.revokeObjectURL(result.url);
        return { supported: true, hasNativeVoice: true };
      }
      if (!result.url) {
        if (result.termsUrl) groqTermsUrl = result.termsUrl;
        if (result.unavailable) this.orpheusDisabled = true;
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

  async speakTextInternal({
    text,
    englishFallbackText,
    language,
    speed,
    volume,
    token,
    onStart,
    onEnd,
  }) {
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
    utterance.pitch = isFemaleVoice(matchedVoice || { name: '' }) ? 1.02 : 1.12;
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

  speakText({ text, englishFallbackText, language, speed, volume = 1.0, muted, onStart, onEnd }) {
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

  speak({ textTa, textEn, language, speed, muted, onStart, onEnd }) {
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
