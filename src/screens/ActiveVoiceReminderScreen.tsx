import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { useCareConnect } from '../context/CareConnectContext';
import { getCategoryMeta, getLanguageOption, LANGUAGE_OPTIONS } from '../data/categories';
import {
  generateHumanSpokenMessage,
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

function isLikelyEcho(spoken: string, lastAiText: string): boolean {
  const a = spoken.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
  const b = lastAiText.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
  if (!a || !b) return false;
  if (a.length >= 12 && b.includes(a)) return true;
  return false;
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
  const callerName = reminder?.callerName || user.name || 'Caregiver';
  const callerAvatar = reminder?.callerAvatarUrl ?? user.avatarUrl;

  const fallbackMessage =
    activeCallLanguage === 'en'
      ? reminder?.messageEn || ''
      : activeCallLanguage === reminder?.language && reminder?.messageTa
        ? reminder.messageTa
        : getCategoryMeta(reminder?.category || 'medicine').buildMessageByLang(
            activeCallLanguage,
            reminder?.memberName.split(' ')[0] || 'Loved One',
          );

  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isPreparing, setIsPreparing] = useState(false);
  const [conversationResolved, setConversationResolved] = useState(false);
  const [handsFreeMic, setHandsFreeMic] = useState(true);
  const [loudspeaker, setLoudspeaker] = useState(false);
  const [micNote, setMicNote] = useState<string | null>(null);

  const [spokenMessage, setSpokenMessage] = useState(fallbackMessage);
  const [history, setHistory] = useState<VoiceTurn[]>([]);
  const [confirmedDone, setConfirmedDone] = useState<boolean>(true);
  const [needsFollowUp, setNeedsFollowUp] = useState<boolean>(false);
  const [snoozeMinutes, setSnoozeMinutes] = useState<number | undefined>(undefined);
  const [aiReportSummary, setAiReportSummary] = useState<string>('');

  const mountedRef = useRef(true);
  const openingTriggeredRef = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const loudspeakerRef = useRef(loudspeaker);
  loudspeakerRef.current = loudspeaker;
  const handsFreeRef = useRef(handsFreeMic);
  handsFreeRef.current = handsFreeMic;
  const historyRef = useRef<VoiceTurn[]>(history);
  historyRef.current = history;
  const activeLangRef = useRef(activeCallLanguage);
  activeLangRef.current = activeCallLanguage;
  const lastAiTextRef = useRef(spokenMessage);
  lastAiTextRef.current = spokenMessage;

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

  const handleVoiceInputRef = useRef<(spoken: string) => Promise<void>>(async () => {});

  const startAutoVoiceListening = useCallback(() => {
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
      rec.lang = 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.continuous = false;

      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        setIsListening(false);
        recognitionRef.current = null;
        if (transcript.trim() && !isLikelyEcho(transcript, lastAiTextRef.current)) {
          void handleVoiceInputRef.current(transcript);
        } else if (mountedRef.current && handsFreeRef.current) {
          window.setTimeout(() => startAutoVoiceListening(), 400);
        }
      };
      rec.onerror = (ev) => {
        setIsListening(false);
        recognitionRef.current = null;
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setHandsFreeMic(false);
          setMicNote('Allow microphone permission to reply by voice.');
        } else if (ev.error === 'no-speech' && mountedRef.current && handsFreeRef.current) {
          window.setTimeout(() => startAutoVoiceListening(), 400);
        }
      };
      rec.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
      setMicNote(null);
    } catch {
      // Ignore auto-start failure
    }
  }, []);

  const playSpokenMessage = useCallback(
    async (text: string, lang: VoiceLanguage, useLoudspeaker: boolean, listenAfter = true) => {
      if (!text.trim()) return;
      stopListening();
      speechService.setPreferredVoice(settings.preferredVoice);
      await speechService.speakHumanVoice({
        text,
        englishFallbackText: reminder?.messageEn,
        language: lang,
        speed: settings.speakingSpeed,
        loudspeaker: useLoudspeaker,
        onStart: () => {
          if (mountedRef.current) setIsSpeaking(true);
        },
        onEnd: () => {
          if (mountedRef.current) {
            setIsSpeaking(false);
            if (listenAfter && handsFreeRef.current) {
              window.setTimeout(() => startAutoVoiceListening(), 650);
            }
          }
        },
      });
    },
    [
      reminder?.messageEn,
      settings.preferredVoice,
      settings.speakingSpeed,
      startAutoVoiceListening,
      stopListening,
    ],
  );

  const handleVoiceInput = useCallback(
    async (spoken: string) => {
      const clean = spoken.trim();
      if (!clean || !reminder) return;

      stopListening();
      setMicNote(null);
      const nextHistory: VoiceTurn[] = [...historyRef.current, { role: 'user', text: clean }];
      setHistory(nextHistory);
      setIsPreparing(true);

      let aiReply = '';
      let stopAfter = false;
      try {
        const groqOk = await isGroqServerConfigured();
        if (groqOk) {
          const res = await generateHumanSpokenMessage({
            reminder,
            callerName,
            language: activeLangRef.current,
            history: nextHistory,
            userSaid: clean,
            isOpening: false,
          });
          aiReply = res.reply;
          if (res.reportSummary) {
            setAiReportSummary(res.reportSummary);
          }
          if (res.snoozeMinutes) {
            setSnoozeMinutes(res.snoozeMinutes);
          }
          if (res.needsFollowUp) {
            setConfirmedDone(false);
            setNeedsFollowUp(true);
          } else if (res.confirmedDone) {
            setConfirmedDone(true);
            setNeedsFollowUp(false);
            setSnoozeMinutes(undefined);
          }
          if (res.shouldStopListening) {
            stopAfter = true;
            setConversationResolved(true);
            setHandsFreeMic(false);
            handsFreeRef.current = false;
          }
        }
      } catch {
        // Fallback below
      }

      if (!mountedRef.current) return;
      if (!aiReply) {
        aiReply = `Thank you for letting me know. I will update ${callerName} right away.`;
        stopAfter = true;
        setConversationResolved(true);
        setHandsFreeMic(false);
        handsFreeRef.current = false;
      }

      setIsPreparing(false);
      setSpokenMessage(aiReply);
      setHistory((prev) => [...prev, { role: 'assistant', text: aiReply }]);
      await playSpokenMessage(aiReply, activeLangRef.current, loudspeakerRef.current, !stopAfter);
    },
    [callerName, playSpokenMessage, reminder, stopListening],
  );

  handleVoiceInputRef.current = handleVoiceInput;

  const toggleVoiceMic = useCallback(async () => {
    if (isListening) {
      setHandsFreeMic(false);
      stopListening();
      return;
    }

    setConversationResolved(false);
    setHandsFreeMic(true);
    handsFreeRef.current = true;
    setMicNote(null);
    speechService.stop();
    setIsSpeaking(false);

    const SpeechRecCtor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike })
        .webkitSpeechRecognition;

    if (SpeechRecCtor) {
      startAutoVoiceListening();
      return;
    }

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
            setIsPreparing(true);
            try {
              const text = await transcribeAudioWithGroq(blob);
              setIsPreparing(false);
              if (text) {
                void handleVoiceInput(text);
              }
            } catch {
              setIsPreparing(false);
              setMicNote('Could not understand voice. Please try speaking again.');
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
        setMicNote('Allow microphone access to reply by voice.');
      }
    } else {
      setMicNote('Voice input is not supported in this browser.');
    }
  }, [handleVoiceInput, isListening, startAutoVoiceListening, stopListening]);

  // Ticking call timer
  useEffect(() => {
    const timer = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Guard against StrictMode double-trigger so only ONE female voice plays on call accept
  useEffect(() => {
    mountedRef.current = true;
    if (openingTriggeredRef.current) {
      return () => {
        mountedRef.current = false;
        stopListening();
        speechService.stop();
      };
    }
    openingTriggeredRef.current = true;

    const startHumanVoice = async () => {
      if (!reminder) return;
      setIsPreparing(true);
      let messageToSpeak = fallbackMessage;

      try {
        const groqOk = await isGroqServerConfigured();
        if (groqOk) {
          const res = await generateHumanSpokenMessage({
            reminder,
            callerName,
            language: activeCallLanguage,
            isOpening: true,
          });
          if (res.reply) {
            messageToSpeak = res.reply;
          }
        }
      } catch {
        // Fallback to scheduled reminder message
      }

      if (!mountedRef.current) return;
      setIsPreparing(false);
      setSpokenMessage(messageToSpeak);
      setHistory(messageToSpeak ? [{ role: 'assistant', text: messageToSpeak }] : []);
      await playSpokenMessage(messageToSpeak, activeCallLanguage, loudspeakerRef.current, true);
    };

    void startHumanVoice();

    return () => {
      mountedRef.current = false;
      stopListening();
      speechService.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLanguageChange = async (nextLang: VoiceLanguage) => {
    setActiveCallLanguage(nextLang);
    if (!reminder) return;

    setIsPreparing(true);
    let nextText = await translateTextWithGroq({
      text: spokenMessage || reminder.messageEn,
      targetLanguage: nextLang,
    });
    if (!mountedRef.current) return;
    setIsPreparing(false);

    if (!nextText) {
      nextText = getCategoryMeta(reminder.category).buildMessageByLang(
        nextLang,
        reminder.memberName.split(' ')[0] || 'Loved One',
      );
    }

    setSpokenMessage(nextText);
    setHistory((prev) => [...prev, { role: 'assistant', text: nextText }]);
    await playSpokenMessage(nextText, nextLang, loudspeaker, !conversationResolved);
  };

  const handleReplay = () => {
    void playSpokenMessage(spokenMessage, activeCallLanguage, loudspeaker, !conversationResolved);
  };

  const handleToggleOutputMode = () => {
    const next = !loudspeaker;
    setLoudspeaker(next);
    loudspeakerRef.current = next;
    void speechService.setEarpieceMode(!next);
    if (isSpeaking && !speechService.isPlayingDirectAudio()) {
      void playSpokenMessage(spokenMessage, activeCallLanguage, next, !conversationResolved);
    }
  };

  const handleEndCall = () => {
    stopListening();
    speechService.stop();
    const receiverName = reminder?.memberName || 'Receiver';
    const durationStr = formatCallDuration(elapsedSeconds);
    const userReplies = history.filter((t) => t.role === 'user').map((t) => t.text);
    const lastReply = userReplies[userReplies.length - 1];

    const headline =
      aiReportSummary ||
      (lastReply
        ? `${receiverName} said "${lastReply}" (${
            snoozeMinutes
              ? `Snoozed ${snoozeMinutes} mins`
              : needsFollowUp
                ? 'Needs follow-up'
                : 'Confirmed Done'
          })`
        : `${receiverName} attended "${reminder?.title || 'Voice Reminder'}" (${durationStr}).`);

    const transcriptLines = history.map((turn) => {
      const label = turn.role === 'assistant' ? 'AI' : receiverName;
      return `${label}: ${turn.text}`;
    });

    const summary =
      transcriptLines.length > 0
        ? `${headline}\n---\n${transcriptLines.join('\n')}`
        : headline;

    endActiveCall(elapsedSeconds, {
      confirmedDone: !needsFollowUp && confirmedDone,
      snoozeMinutes,
      summary,
    });
  };

  const langOpt = getLanguageOption(activeCallLanguage);

  return (
    <div className="min-h-screen bg-light-primary text-light-on-primary font-body">
      <main className="min-h-screen w-full max-w-[390px] mx-auto flex flex-col justify-between px-page-margin py-gutter-xl">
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

        {/* Clean Phone Call View: Caller Avatar, Name, Status & Voice Waveform */}
        <section className="flex flex-col items-center text-center gap-gutter-lg my-auto">
          <Avatar
            src={callerAvatar}
            name={callerName}
            className="w-28 h-28 rounded-full border-4 border-light-on-primary/80 shadow-xl"
          />

          <div className="flex flex-col items-center gap-gutter-xs">
            <h1 className="font-display text-display-lg-mobile text-light-on-primary">
              {callerName}
            </h1>
            <p className="font-body text-body-lg text-light-on-primary/90">
              {reminder?.title || 'Voice Reminder'} • {langOpt.shortLabel}
            </p>
            <span className="inline-flex items-center gap-1.5 px-gutter-md py-1 mt-1 rounded-full bg-light-on-primary/15 font-label text-label-sm text-light-on-primary">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                {isPreparing
                  ? 'auto_awesome'
                  : isListening
                    ? 'mic'
                    : conversationResolved
                      ? 'check_circle'
                      : loudspeaker
                        ? 'volume_up'
                        : 'phone_in_talk'}
              </span>
              <span>
                {isPreparing
                  ? 'Connecting...'
                  : isSpeaking
                    ? loudspeaker
                      ? 'Speaking (Loudspeaker)'
                      : 'Speaking (Earpiece)'
                    : isListening
                      ? 'Listening to your voice...'
                      : conversationResolved
                        ? 'Confirmed — Tap End Call'
                        : 'Tap Speak to Reply'}
              </span>
            </span>
          </div>

          {/* Animated Voice Waveform */}
          <div
            className="flex items-center justify-center gap-gutter-xs h-16 px-gutter-md"
            aria-label={isSpeaking || isListening ? 'Voice active' : 'Voice ready'}
          >
            <span
              className={`w-2 h-8 rounded-full bg-light-on-primary/80 ${
                isSpeaking || isListening ? 'wave-bar' : 'wave-bar-idle'
              }`}
            />
            <span
              className={`w-2 h-14 rounded-full bg-light-on-primary ${
                isSpeaking || isListening ? 'wave-bar wave-bar-delay-1' : 'wave-bar-idle'
              }`}
            />
            <span
              className={`w-2 h-11 rounded-full bg-light-on-primary/90 ${
                isSpeaking || isListening ? 'wave-bar wave-bar-delay-2' : 'wave-bar-idle'
              }`}
            />
            <span
              className={`w-2 h-16 rounded-full bg-light-on-primary ${
                isSpeaking || isListening ? 'wave-bar wave-bar-delay-3' : 'wave-bar-idle'
              }`}
            />
            <span
              className={`w-2 h-10 rounded-full bg-light-on-primary/85 ${
                isSpeaking || isListening ? 'wave-bar wave-bar-delay-1' : 'wave-bar-idle'
              }`}
            />
            <span
              className={`w-2 h-14 rounded-full bg-light-on-primary ${
                isSpeaking || isListening ? 'wave-bar wave-bar-delay-2' : 'wave-bar-idle'
              }`}
            />
            <span
              className={`w-2 h-8 rounded-full bg-light-on-primary/80 ${
                isSpeaking || isListening ? 'wave-bar' : 'wave-bar-idle'
              }`}
            />
          </div>

          {micNote && (
            <p className="font-body text-body-md text-light-on-primary/90 px-gutter-md">
              {micNote}
            </p>
          )}
        </section>

        {/* Bottom Call Controls: Replay + Voice Mic + Earpiece/Speaker + End Call */}
        <footer className="flex flex-col items-center gap-gutter-lg pb-gutter-sm">
          <div className="flex items-center justify-center gap-gutter-lg">
            <div className="flex flex-col items-center gap-1">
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
              <span className="font-label text-label-sm text-light-on-primary/85">Replay</span>
            </div>

            <div className="flex flex-col items-center gap-1">
              <button
                type="button"
                onClick={() => void toggleVoiceMic()}
                disabled={isPreparing}
                className={`w-16 h-16 rounded-full flex items-center justify-center shadow-lg active:scale-95 transition-transform ${
                  isListening
                    ? 'bg-success text-on-success ring-4 ring-light-on-primary/40'
                    : 'bg-light-surface-container-lowest text-light-primary'
                }`}
                aria-label={isListening ? 'Listening' : 'Speak Reply'}
              >
                <span
                  className="material-symbols-outlined text-[30px]"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                  aria-hidden="true"
                >
                  {isListening ? 'graphic_eq' : 'mic'}
                </span>
              </button>
              <span className="font-label text-label-sm text-light-on-primary/85">
                {isListening ? 'Listening' : 'Speak'}
              </span>
            </div>

            <div className="flex flex-col items-center gap-1">
              <button
                type="button"
                onClick={handleToggleOutputMode}
                className={`w-14 h-14 rounded-full flex items-center justify-center shadow-sm transition-colors ${
                  loudspeaker
                    ? 'bg-light-surface-container-lowest text-light-primary'
                    : 'bg-light-on-primary/20 text-light-on-primary border border-light-on-primary/40'
                }`}
                aria-label={loudspeaker ? 'Loudspeaker On' : 'Phone Earpiece Mode'}
              >
                <span
                  className="material-symbols-outlined text-[26px]"
                  style={loudspeaker ? { fontVariationSettings: "'FILL' 1" } : undefined}
                  aria-hidden="true"
                >
                  {loudspeaker ? 'volume_up' : 'phone_in_talk'}
                </span>
              </button>
              <span className="font-label text-label-sm text-light-on-primary/85">
                {loudspeaker ? 'Speaker' : 'Earpiece'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleEndCall}
            className="w-full min-h-14 rounded-full bg-call-decline text-on-call-decline shadow-xl flex items-center justify-center gap-gutter-sm hover:opacity-95 active:scale-[0.98] transition-transform duration-state-change ease-state-change"
          >
            <span
              className="material-symbols-outlined text-[24px]"
              style={{ fontVariationSettings: "'FILL' 1" }}
              aria-hidden="true"
            >
              call_end
            </span>
            <span className="font-label text-label-lg">End Call</span>
          </button>
        </footer>
      </main>
    </div>
  );
};
