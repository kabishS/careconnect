import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { useCareConnect } from '../context/CareConnectContext';
import { CATEGORY_META, getLanguageOption, LANGUAGE_OPTIONS } from '../data/categories';
import {
  generateCareAiReply,
  isGroqServerConfigured,
  transcribeAudioWithGroq,
  translateTextWithGroq,
  VoiceTurn,
} from '../services/groqVoiceService';
import { speechService } from '../services/speechService';
import { VoiceLanguage } from '../types';
import { formatCallDuration } from '../utils/formatters';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
}
interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const ActiveVoiceReminderScreen: React.FC = () => {
  const {
    user,
    activeCallReminder,
    reminders,
    activeCallLanguage,
    setActiveCallLanguage,
    settings,
    endActiveCall,
  } = useCareConnect();

  const reminder = activeCallReminder || reminders[0];
  const category = reminder ? CATEGORY_META[reminder.category] : CATEGORY_META.medicine;
  const callerName = reminder?.callerName || user.name || 'Caregiver';
  const callerAvatar = reminder?.callerAvatarUrl ?? user.avatarUrl;

  const fallbackGreeting =
    activeCallLanguage === 'en'
      ? reminder?.messageEn || ''
      : activeCallLanguage === reminder?.language && reminder?.messageTa
        ? reminder.messageTa
        : CATEGORY_META[reminder?.category || 'medicine'].buildMessageByLang(
            activeCallLanguage,
            reminder?.memberName.split(' ')[0] || 'Loved One',
          );

  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [handsFreeMic, setHandsFreeMic] = useState(true);
  const [speakerOn, setSpeakerOn] = useState(settings.autoSpeakerphone);
  const [nativeVoiceMissing, setNativeVoiceMissing] = useState(false);
  const [confirmedDone, setConfirmedDone] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [textInput, setTextInput] = useState('');

  const [currentAiText, setCurrentAiText] = useState(fallbackGreeting);
  const [history, setHistory] = useState<VoiceTurn[]>([]);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const mountedRef = useRef(true);
  const historyRef = useRef<VoiceTurn[]>(history);
  historyRef.current = history;
  const speakerOnRef = useRef(speakerOn);
  speakerOnRef.current = speakerOn;
  const handsFreeRef = useRef(handsFreeMic);
  handsFreeRef.current = handsFreeMic;
  const activeLangRef = useRef(activeCallLanguage);
  activeLangRef.current = activeCallLanguage;

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    setIsListening(false);
  }, []);

  const handleUserUtteranceRef = useRef<(spoken: string) => Promise<void>>(async () => {});

  const startSpeechRecognitionAuto = useCallback(() => {
    if (!mountedRef.current || !handsFreeRef.current) return;
    if (recognitionRef.current) return;

    const SpeechRecCtor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike })
        .webkitSpeechRecognition;

    if (!SpeechRecCtor) return;

    try {
      const rec = new SpeechRecCtor();
      rec.lang = getLanguageOption(activeLangRef.current).speechLang;
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.continuous = false;

      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        setIsListening(false);
        recognitionRef.current = null;
        if (transcript.trim()) {
          void handleUserUtteranceRef.current(transcript);
        }
      };
      rec.onerror = (ev) => {
        setIsListening(false);
        recognitionRef.current = null;
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setHandsFreeMic(false);
          setMicError('Microphone blocked. Allow mic permission or tap a quick reply below.');
        }
      };
      rec.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
    } catch {
      // Ignore auto-listen failure
    }
  }, []);

  const speakUtterance = useCallback(
    (text: string, lang: VoiceLanguage, autoListenAfter = true) => {
      stopListening();
      const result = speechService.speakText({
        text,
        language: lang,
        speed: settings.speakingSpeed,
        muted: !speakerOnRef.current,
        onStart: () => setIsSpeaking(true),
        onEnd: () => {
          setIsSpeaking(false);
          if (autoListenAfter && mountedRef.current && handsFreeRef.current) {
            window.setTimeout(() => {
              startSpeechRecognitionAuto();
            }, 250);
          }
        },
      });
      setNativeVoiceMissing(result.supported && !result.hasNativeVoice);
    },
    [settings.speakingSpeed, startSpeechRecognitionAuto, stopListening],
  );

  const handleUserUtterance = useCallback(
    async (spoken: string) => {
      const clean = spoken.trim();
      if (!clean || !reminder) return;

      stopListening();
      setMicError(null);
      const userTurn: VoiceTurn = { role: 'user', text: clean };
      const nextHist = [...historyRef.current, userTurn];
      setHistory(nextHist);
      setIsThinking(true);

      try {
        const res = await generateCareAiReply({
          reminder,
          callerName,
          language: activeLangRef.current,
          history: nextHist,
          userSaid: clean,
        });

        if (!mountedRef.current) return;
        setCurrentAiText(res.reply);
        setHistory((prev) => [...prev, { role: 'assistant', text: res.reply }]);
        if (res.confirmedDone) {
          setConfirmedDone(true);
        }

        speakUtterance(res.reply, activeLangRef.current, !res.shouldEndCall);
      } catch (err) {
        if (!mountedRef.current) return;
        setMicError(err instanceof Error ? err.message : 'AI voice reply failed.');
      } finally {
        if (mountedRef.current) setIsThinking(false);
      }
    },
    [callerName, reminder, speakUtterance, stopListening],
  );

  handleUserUtteranceRef.current = handleUserUtterance;

  const toggleManualListening = useCallback(async () => {
    if (isListening) {
      setHandsFreeMic(false);
      stopListening();
      return;
    }

    setHandsFreeMic(true);
    setMicError(null);
    speechService.stop();
    setIsSpeaking(false);

    const SpeechRecCtor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike })
        .webkitSpeechRecognition;

    if (SpeechRecCtor) {
      startSpeechRecognitionAuto();
      return;
    }

    // Fallback: record audio and transcribe via backend Groq Whisper
    const groqOk = await isGroqServerConfigured();
    if (navigator.mediaDevices?.getUserMedia && groqOk) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const recorder = new MediaRecorder(stream);
        recordedChunksRef.current = [];
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) recordedChunksRef.current.push(e.data);
        };
        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          setIsListening(false);
          const blob = new Blob(recordedChunksRef.current, {
            type: recorder.mimeType || 'audio/webm',
          });
          if (blob.size > 0) {
            setIsThinking(true);
            try {
              const text = await transcribeAudioWithGroq(blob, activeLangRef.current);
              setIsThinking(false);
              if (text) {
                void handleUserUtterance(text);
              }
            } catch (err) {
              setIsThinking(false);
              setMicError(err instanceof Error ? err.message : 'Voice transcription failed.');
            }
          }
        };
        mediaRecorderRef.current = recorder;
        recorder.start();
        setIsListening(true);
        window.setTimeout(() => {
          if (recorder.state === 'recording') {
            recorder.stop();
          }
        }, 5000);
      } catch {
        setMicError('Microphone permission denied. Tap a quick reply below.');
      }
    } else {
      setMicError('Voice input unavailable in this browser. Tap a quick reply below.');
    }
  }, [handleUserUtterance, isListening, startSpeechRecognitionAuto, stopListening]);

  // Ticking call timer
  useEffect(() => {
    const timer = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Opening natural Groq greeting when call is answered
  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;

    const startCallGreeting = async () => {
      if (!reminder) return;
      setIsThinking(true);
      try {
        const groqOk = await isGroqServerConfigured();
        if (groqOk) {
          const res = await generateCareAiReply({
            reminder,
            callerName,
            language: activeCallLanguage,
            history: [],
            isOpening: true,
          });
          if (cancelled || !mountedRef.current) return;
          setCurrentAiText(res.reply);
          setHistory([{ role: 'assistant', text: res.reply }]);
          setIsThinking(false);
          speakUtterance(res.reply, activeCallLanguage, true);
          return;
        }
      } catch {
        // Fallback to scheduled reminder text if AI unreachable
      }

      if (cancelled || !mountedRef.current) return;
      setIsThinking(false);
      setCurrentAiText(fallbackGreeting);
      setHistory(fallbackGreeting ? [{ role: 'assistant', text: fallbackGreeting }] : []);
      speakUtterance(fallbackGreeting, activeCallLanguage, true);
    };

    void startCallGreeting();

    return () => {
      cancelled = true;
      mountedRef.current = false;
      stopListening();
      speechService.stop();
    };
    // Only run once when the call connects
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLanguageChange = async (nextLang: VoiceLanguage) => {
    setActiveCallLanguage(nextLang);
    if (!reminder) return;

    setIsThinking(true);
    let nextText = await translateTextWithGroq({
      text: currentAiText || reminder.messageEn,
      targetLanguage: nextLang,
    });
    setIsThinking(false);

    if (!nextText) {
      nextText = CATEGORY_META[reminder.category].buildMessageByLang(
        nextLang,
        reminder.memberName.split(' ')[0] || 'Loved One',
      );
    }

    setCurrentAiText(nextText);
    setHistory((prev) => [...prev, { role: 'assistant', text: nextText }]);
    speakUtterance(nextText, nextLang, true);
  };

  const handleReplay = () => {
    speakUtterance(currentAiText, activeCallLanguage, true);
  };

  const handleToggleSpeaker = () => {
    const next = !speakerOn;
    setSpeakerOn(next);
    speakerOnRef.current = next;
    if (!next) {
      speechService.stop();
      setIsSpeaking(false);
    }
  };

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim()) return;
    const msg = textInput;
    setTextInput('');
    void handleUserUtterance(msg);
  };

  const handleFinishCall = () => {
    stopListening();
    speechService.stop();

    const userReplies = history.filter((t) => t.role === 'user').map((t) => t.text);
    const lastUserMsg = userReplies[userReplies.length - 1];
    const receiverName = reminder?.memberName || 'Receiver';
    const durationStr = formatCallDuration(elapsedSeconds);

    const summary = lastUserMsg
      ? `${receiverName} said: "${lastUserMsg}" • ${confirmedDone ? 'Confirmed Done' : 'Completed'} (${durationStr})`
      : `${receiverName} attended the voice call (${durationStr}).`;

    endActiveCall(elapsedSeconds, { confirmedDone, summary });
  };

  const langOpt = getLanguageOption(activeCallLanguage);

  return (
    <div className="min-h-screen bg-light-primary text-light-on-primary font-body">
      <main className="min-h-screen w-full max-w-[390px] mx-auto flex flex-col justify-between px-page-margin py-gutter-lg gap-gutter-md">
        {/* Top Status & 5-Language Selector */}
        <header className="flex items-center justify-between gap-gutter-sm">
          <div className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-on-primary/15 text-light-on-primary">
            <span className="w-2.5 h-2.5 rounded-full bg-success" aria-hidden="true" />
            <span className="font-mono text-mono-md tabular-nums">
              {formatCallDuration(elapsedSeconds)}
            </span>
          </div>

          <label className="inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-primary font-label text-label-sm shadow-sm">
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              translate
            </span>
            <select
              aria-label="Speaking language"
              value={activeCallLanguage}
              onChange={(e) => void handleLanguageChange(e.target.value as VoiceLanguage)}
              className="bg-transparent border-0 p-0 pr-5 font-label text-label-sm text-light-primary focus:ring-0 cursor-pointer"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.shortLabel}
                </option>
              ))}
            </select>
          </label>
        </header>

        {/* Caller Profile & Animated Voice Waveform */}
        <section className="flex flex-col items-center text-center gap-gutter-sm my-auto">
          <Avatar
            src={callerAvatar}
            name={callerName}
            className="w-20 h-20 rounded-full border-4 border-light-on-primary/80 shadow-lg"
          />

          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-md text-light-on-primary">{callerName}</h1>
            <p className="font-body text-body-md text-light-on-primary/85">
              Live AI Voice Call • {langOpt.label} ({langOpt.nativeLabel})
            </p>
          </div>

          {/* Animated Voice Waveform */}
          <div
            className="flex items-center justify-center gap-gutter-xs h-12 px-gutter-md"
            aria-label={isSpeaking ? 'Voice waveform playing' : 'Voice waveform ready'}
          >
            <span
              className={`w-1.5 h-7 rounded-full bg-light-on-primary/80 ${
                isSpeaking || isListening ? 'wave-bar' : 'wave-bar-idle'
              }`}
            />
            <span
              className={`w-1.5 h-11 rounded-full bg-light-on-primary ${
                isSpeaking || isListening ? 'wave-bar wave-bar-delay-1' : 'wave-bar-idle'
              }`}
            />
            <span
              className={`w-1.5 h-9 rounded-full bg-light-on-primary/90 ${
                isSpeaking || isListening ? 'wave-bar wave-bar-delay-2' : 'wave-bar-idle'
              }`}
            />
            <span
              className={`w-1.5 h-12 rounded-full bg-light-on-primary ${
                isSpeaking || isListening ? 'wave-bar wave-bar-delay-3' : 'wave-bar-idle'
              }`}
            />
            <span
              className={`w-1.5 h-8 rounded-full bg-light-on-primary/85 ${
                isSpeaking || isListening ? 'wave-bar wave-bar-delay-1' : 'wave-bar-idle'
              }`}
            />
            <span
              className={`w-1.5 h-11 rounded-full bg-light-on-primary ${
                isSpeaking || isListening ? 'wave-bar wave-bar-delay-2' : 'wave-bar-idle'
              }`}
            />
            <span
              className={`w-1.5 h-6 rounded-full bg-light-on-primary/80 ${
                isSpeaking || isListening ? 'wave-bar' : 'wave-bar-idle'
              }`}
            />
          </div>

          {/* Spoken Reminder & Interactive AI Conversation Card */}
          <div className="w-full rounded-lg bg-light-surface-container-lowest text-light-on-surface p-gutter-md shadow-lg flex flex-col gap-gutter-sm text-left">
            <div className="flex items-center justify-between gap-gutter-xs">
              <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  {isThinking
                    ? 'auto_awesome'
                    : isListening
                      ? 'mic'
                      : speakerOn
                        ? 'volume_up'
                        : 'volume_off'}
                </span>
                <span>
                  {isThinking
                    ? 'CareConnect Thinking...'
                    : isListening
                      ? 'Listening — Speak now...'
                      : !speakerOn
                        ? 'Speaker Muted'
                        : isSpeaking
                          ? 'AI Speaking...'
                          : 'Tap Mic or Say Hello'}
                </span>
              </span>
              <span className="font-label text-label-sm text-light-on-surface-variant">
                {confirmedDone ? 'Confirmed ✓' : category.label}
              </span>
            </div>

            {/* Conversation History */}
            <div className="max-h-36 overflow-y-auto flex flex-col gap-2 pr-1">
              {history.slice(-4).map((turn, idx) => (
                <div
                  key={idx}
                  className={`rounded-md px-3 py-2 text-body-md ${
                    turn.role === 'assistant'
                      ? 'bg-light-surface-container-low text-light-on-surface'
                      : 'bg-light-secondary-container/70 text-light-on-secondary-container self-end'
                  }`}
                >
                  <span className="font-label text-label-sm block opacity-75">
                    {turn.role === 'assistant' ? 'CareConnect AI' : reminder?.memberName || 'You'}
                  </span>
                  <span>{turn.text}</span>
                </div>
              ))}
            </div>

            {/* Quick-Tap Reply Chips */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {['Hello', 'Yes, I took it', 'Remind me in 10 mins'].map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  disabled={isThinking}
                  onClick={() => void handleUserUtterance(phrase)}
                  className="px-2.5 py-1 rounded-full bg-light-surface-container text-light-primary font-label text-label-sm hover:bg-light-secondary-container disabled:opacity-50"
                >
                  &ldquo;{phrase}&rdquo;
                </button>
              ))}
            </div>

            <form onSubmit={handleTextSubmit} className="flex items-center gap-1.5 pt-1">
              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder={`Speak or type in ${langOpt.shortLabel}...`}
                className="flex-1 min-h-10 px-3 rounded-md bg-light-surface border border-light-outline-variant font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
              />
              <button
                type="submit"
                disabled={isThinking || !textInput.trim()}
                aria-label="Send message to AI"
                className="w-10 h-10 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  send
                </span>
              </button>
            </form>

            {micError && <p className="font-body text-label-sm text-light-error">{micError}</p>}

            {nativeVoiceMissing && (
              <p className="font-body text-label-sm text-warning">
                Note: Your browser has no native {langOpt.label} TTS voice installed—AI conversation
                still displays in {langOpt.label}.
              </p>
            )}
          </div>
        </section>

        {/* Bottom Call Controls & Prominent End Call Button */}
        <footer className="flex flex-col items-center gap-gutter-md pb-gutter-xs">
          <div className="flex items-center justify-center gap-gutter-lg">
            <button
              type="button"
              onClick={handleReplay}
              className="w-14 h-14 rounded-full bg-light-on-primary/15 text-light-on-primary flex items-center justify-center hover:bg-light-on-primary/25 active:scale-95 transition-transform"
              aria-label="Replay Message"
            >
              <span className="material-symbols-outlined text-[26px]" aria-hidden="true">
                replay
              </span>
            </button>

            <button
              type="button"
              onClick={() => void toggleManualListening()}
              disabled={isThinking}
              className={`w-16 h-16 rounded-full flex items-center justify-center shadow-lg active:scale-95 transition-transform ${
                isListening
                  ? 'bg-success text-on-success ring-4 ring-light-on-primary/40'
                  : 'bg-light-surface-container-lowest text-light-primary'
              }`}
              aria-label={isListening ? 'Pause Mic' : 'Tap to Speak to AI'}
            >
              <span
                className="material-symbols-outlined text-[30px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
                aria-hidden="true"
              >
                {isListening ? 'graphic_eq' : 'mic'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleToggleSpeaker}
              className={`w-14 h-14 rounded-full flex items-center justify-center shadow-sm transition-colors ${
                speakerOn
                  ? 'bg-light-surface-container-lowest text-light-primary'
                  : 'bg-light-on-primary/15 text-light-on-primary'
              }`}
              aria-label={speakerOn ? 'Speaker On' : 'Speaker Muted'}
            >
              <span
                className="material-symbols-outlined text-[26px]"
                style={speakerOn ? { fontVariationSettings: "'FILL' 1" } : undefined}
                aria-hidden="true"
              >
                {speakerOn ? 'volume_up' : 'volume_off'}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleFinishCall}
            className="w-full min-h-14 rounded-full bg-call-decline text-on-call-decline shadow-xl flex items-center justify-center gap-gutter-sm hover:opacity-95 active:scale-[0.98] transition-transform duration-state-change ease-state-change"
          >
            <span
              className="material-symbols-outlined text-[24px]"
              style={{ fontVariationSettings: "'FILL' 1" }}
              aria-hidden="true"
            >
              call_end
            </span>
            <span className="font-label text-label-lg">End Call &amp; Send Report</span>
          </button>
        </footer>
      </main>
    </div>
  );
};
