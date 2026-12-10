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

function isLikelyEcho(spoken: string, lastAiText: string, aiSpeechEndedAt: number): boolean {
  const a = spoken.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
  const b = lastAiText.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
  if (!a || !b) return false;
  const msSinceAiEnded = Date.now() - aiSpeechEndedAt;
  if (msSinceAiEnded < 280) return true;
  if (a.length >= 8 && b.includes(a)) return true;
  if (msSinceAiEnded < 2200) {
    const wordsA = a.split(/\s+/).filter((w) => w.length >= 3);
    const wordsB = new Set(b.split(/\s+/));
    if (wordsA.length >= 2) {
      const overlap = wordsA.filter((w) => wordsB.has(w)).length;
      if (overlap / wordsA.length >= 0.65) return true;
    }
  }
  return false;
}

function buildFallbackReply(spoken: string, callerName: string, language: VoiceLanguage): {
  reply: string;
  confirmedDone: boolean;
  needsFollowUp: boolean;
} {
  const lower = spoken.toLowerCase();
  const isDeferred = /\b(not|no|later|busy|can't|cannot|unable|extra|hard|difficult|finished|refill|after|mins|minutes|hour|hours)\b/i.test(
    lower,
  );
  if (isDeferred) {
    return {
      reply:
        language === 'ta'
          ? `Seri, parava illa. Naan ${callerName}-kitta solliduren. Vera edhavadhu udhavi venuma?`
          : `No problem at all, I will let ${callerName} know right away. Would you like me to remind you later?`,
      confirmedDone: false,
      needsFollowUp: true,
    };
  }
  return {
    reply:
      language === 'ta'
        ? `Romba nalla vishayam! Thanni niraiya kudichittu care eduthukkonga. Vera edhavadhu sollalama?`
        : `That's great to hear! Remember to drink a full glass of water too. Let me know if you need anything else.`,
    confirmedDone: true,
    needsFollowUp: false,
  };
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
  const [micLevel, setMicLevel] = useState(0);
  const [conversationResolved, setConversationResolved] = useState(false);
  const [loudspeaker, setLoudspeaker] = useState(false);
  const [micNote, setMicNote] = useState<string | null>(null);

  const [spokenMessage, setSpokenMessage] = useState(fallbackMessage);
  const [history, setHistory] = useState<VoiceTurn[]>([]);
  const [confirmedDone, setConfirmedDone] = useState<boolean>(false);
  const [needsFollowUp, setNeedsFollowUp] = useState<boolean>(false);
  const [snoozeMinutes, setSnoozeMinutes] = useState<number | undefined>(undefined);
  const [aiReportSummary, setAiReportSummary] = useState<string>('');

  const mountedRef = useRef(true);
  const openingTriggeredRef = useRef(false);
  const groqAvailableRef = useRef<boolean | null>(null);

  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sampleBufRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const monitorTimerRef = useRef<number | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recorderModeRef = useRef<'none' | 'listening' | 'barge'>('none');
  const recordedChunksRef = useRef<Blob[]>([]);
  const discardOnStopRef = useRef(false);
  const speechRecRef = useRef<SpeechRecognitionLike | null>(null);
  const listenRestartTimerRef = useRef<number | null>(null);

  const isSpeakingRef = useRef(false);
  const isPreparingRef = useRef(false);
  const resolvedRef = useRef(false);
  const ttsStartedAtRef = useRef(0);
  const aiSpeechEndedAtRef = useRef(0);
  const interactionTokenRef = useRef(0);

  const loudspeakerRef = useRef(loudspeaker);
  loudspeakerRef.current = loudspeaker;
  const historyRef = useRef<VoiceTurn[]>(history);
  historyRef.current = history;
  const activeLangRef = useRef(activeCallLanguage);
  activeLangRef.current = activeCallLanguage;
  const lastAiTextRef = useRef(spokenMessage);
  lastAiTextRef.current = spokenMessage;

  const ensureGroqReady = useCallback(async (): Promise<boolean> => {
    if (groqAvailableRef.current !== null) return groqAvailableRef.current;
    const ok = await isGroqServerConfigured();
    groqAvailableRef.current = ok;
    return ok;
  }, []);

  const cancelActiveRecorder = useCallback(() => {
    if (listenRestartTimerRef.current !== null) {
      window.clearTimeout(listenRestartTimerRef.current);
      listenRestartTimerRef.current = null;
    }
    if (speechRecRef.current) {
      const rec = speechRecRef.current;
      speechRecRef.current = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        // Ignore
      }
    }
    if (mediaRecorderRef.current) {
      const mr = mediaRecorderRef.current;
      mediaRecorderRef.current = null;
      recorderModeRef.current = 'none';
      discardOnStopRef.current = true;
      mr.ondataavailable = null;
      mr.onstop = null;
      if (mr.state !== 'inactive') {
        try {
          mr.stop();
        } catch {
          // Ignore
        }
      }
    }
    if (mountedRef.current) {
      setIsListening(false);
    }
  }, []);

  const teardownMicSession = useCallback(() => {
    cancelActiveRecorder();
    if (monitorTimerRef.current !== null) {
      window.clearInterval(monitorTimerRef.current);
      monitorTimerRef.current = null;
    }
    if (micStreamRef.current) {
      try {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
      } catch {
        // Ignore
      }
      micStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        void audioCtxRef.current.close();
      } catch {
        // Ignore
      }
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    sampleBufRef.current = null;
    speechService.setExternalMicActive(false);
  }, [cancelActiveRecorder]);

  const handleVoiceInputRef = useRef<(spoken: string) => Promise<void>>(async () => {});
  const startListeningCycleRef = useRef<() => void>(() => {});

  const startSpeechRecFallback = useCallback(() => {
    if (!mountedRef.current || resolvedRef.current || isSpeakingRef.current || isPreparingRef.current) {
      return;
    }
    if (speechRecRef.current) return;

    const SpeechRecCtor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike })
        .webkitSpeechRecognition;

    if (!SpeechRecCtor) {
      setMicNote('Voice input is not supported in this browser.');
      return;
    }

    try {
      const rec = new SpeechRecCtor();
      rec.lang = 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.continuous = false;
      let delivered = false;

      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        delivered = true;
        speechRecRef.current = null;
        setIsListening(false);
        if (
          transcript.trim() &&
          !isSpeakingRef.current &&
          !isPreparingRef.current &&
          !isLikelyEcho(transcript, lastAiTextRef.current, aiSpeechEndedAtRef.current)
        ) {
          void handleVoiceInputRef.current(transcript);
        } else if (mountedRef.current && !resolvedRef.current && !isSpeakingRef.current) {
          listenRestartTimerRef.current = window.setTimeout(() => startListeningCycleRef.current(), 200);
        }
      };

      rec.onerror = (ev) => {
        speechRecRef.current = null;
        setIsListening(false);
        if (ev.error === 'not-allowed') {
          setMicNote('Allow microphone permission for automatic voice replies.');
          return;
        }
        if (!delivered && mountedRef.current && !resolvedRef.current && !isSpeakingRef.current) {
          listenRestartTimerRef.current = window.setTimeout(() => startListeningCycleRef.current(), 350);
        }
      };

      rec.onend = () => {
        if (speechRecRef.current === rec) speechRecRef.current = null;
        setIsListening(false);
        if (!delivered && mountedRef.current && !resolvedRef.current && !isSpeakingRef.current && !isPreparingRef.current) {
          listenRestartTimerRef.current = window.setTimeout(() => startListeningCycleRef.current(), 200);
        }
      };

      speechRecRef.current = rec;
      rec.start();
      setIsListening(true);
      setMicNote(null);
    } catch {
      speechRecRef.current = null;
    }
  }, []);

  const vadStateRef = useRef({
    hasSpeech: false,
    speechFrames: 0,
    bargeFrames: 0,
    speechStartedAt: 0,
    lastVoiceAt: 0,
    recordingStartedAt: 0,
  });

  const startRecorderCycle = useCallback((asBarge = false) => {
    const stream = micStreamRef.current;
    if (!mountedRef.current || resolvedRef.current) return;
    if (!stream || typeof MediaRecorder === 'undefined') {
      if (!asBarge) startSpeechRecFallback();
      return;
    }
    if (!asBarge && (isSpeakingRef.current || isPreparingRef.current)) return;
    if (mediaRecorderRef.current) return;

    try {
      const recorder = new MediaRecorder(stream);
      recordedChunksRef.current = [];
      discardOnStopRef.current = false;

      const now = Date.now();
      vadStateRef.current = {
        hasSpeech: asBarge,
        speechFrames: asBarge ? 2 : 0,
        bargeFrames: 0,
        speechStartedAt: asBarge ? now : 0,
        lastVoiceAt: now,
        recordingStartedAt: now,
      };

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        if (mediaRecorderRef.current === recorder) {
          mediaRecorderRef.current = null;
          recorderModeRef.current = 'none';
        }
        const shouldDiscard = discardOnStopRef.current;
        const vad = vadStateRef.current;
        const speechDurationMs = vad.hasSpeech ? Date.now() - vad.speechStartedAt : 0;
        const blob = new Blob(recordedChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });

        if (mountedRef.current) setIsListening(false);
        if (shouldDiscard || !mountedRef.current || resolvedRef.current) return;

        if (
          vad.hasSpeech &&
          speechDurationMs >= 260 &&
          blob.size > 1000 &&
          !isSpeakingRef.current &&
          !isPreparingRef.current
        ) {
          isPreparingRef.current = true;
          setIsPreparing(true);
          try {
            const text = await transcribeAudioWithGroq(blob, activeLangRef.current);
            if (!mountedRef.current) return;
            if (
              text.trim() &&
              !isSpeakingRef.current &&
              !isLikelyEcho(text, lastAiTextRef.current, aiSpeechEndedAtRef.current)
            ) {
              await handleVoiceInputRef.current(text);
              return;
            }
          } catch {
            // Silently recover & keep continuous listening active
          }
          if (mountedRef.current) {
            isPreparingRef.current = false;
            setIsPreparing(false);
          }
        }

        if (mountedRef.current && !resolvedRef.current && !isSpeakingRef.current && !isPreparingRef.current) {
          listenRestartTimerRef.current = window.setTimeout(() => startListeningCycleRef.current(), 60);
        }
      };

      mediaRecorderRef.current = recorder;
      recorderModeRef.current = asBarge ? 'barge' : 'listening';
      recorder.start(200);
      setIsListening(true);
      setMicNote(null);
    } catch {
      mediaRecorderRef.current = null;
      recorderModeRef.current = 'none';
      if (!asBarge) startSpeechRecFallback();
    }
  }, [startSpeechRecFallback]);

  startListeningCycleRef.current = () => startRecorderCycle(false);

  const initContinuousMicSession = useCallback(async () => {
    if (micStreamRef.current || !navigator.mediaDevices?.getUserMedia) {
      if (!navigator.mediaDevices?.getUserMedia) {
        startSpeechRecFallback();
      }
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });

      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      micStreamRef.current = stream;
      speechService.setExternalMicActive(true);
      void speechService.setEarpieceMode(!loudspeakerRef.current);
      setMicNote(null);

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => undefined);
        }
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        src.connect(analyser);
        analyserRef.current = analyser;
        sampleBufRef.current = new Uint8Array(new ArrayBuffer(analyser.fftSize));
      }

      if (monitorTimerRef.current !== null) {
        window.clearInterval(monitorTimerRef.current);
      }

      monitorTimerRef.current = window.setInterval(() => {
        if (!mountedRef.current || resolvedRef.current) return;
        const analyser = analyserRef.current;
        const sampleBuf = sampleBufRef.current;
        let rms = 0;

        if (analyser && sampleBuf) {
          analyser.getByteTimeDomainData(sampleBuf);
          let sumSq = 0;
          for (let i = 0; i < sampleBuf.length; i += 1) {
            const v = (sampleBuf[i] - 128) / 128;
            sumSq += v * v;
          }
          rms = Math.sqrt(sumSq / sampleBuf.length);
          const normalized = Math.min(1, Math.max(0, (rms - 0.008) * 7.5));
          setMicLevel(normalized);
        }

        const now = Date.now();

        // Hands-free Speak-to-Interrupt (Barge-In) while AI is talking
        if (isSpeakingRef.current && !isPreparingRef.current) {
          const bargeThreshold = loudspeakerRef.current ? 0.088 : 0.055;
          if (now - ttsStartedAtRef.current > 650 && rms >= bargeThreshold) {
            vadStateRef.current.bargeFrames += 1;
            if (vadStateRef.current.bargeFrames >= 4) {
              vadStateRef.current.bargeFrames = 0;
              interactionTokenRef.current += 1;
              speechService.stop();
              isSpeakingRef.current = false;
              setIsSpeaking(false);
              aiSpeechEndedAtRef.current = now;
              startRecorderCycle(true);
            }
          } else {
            vadStateRef.current.bargeFrames = 0;
          }
          return;
        }

        if (isPreparingRef.current) return;

        // Active VAD utterance capture & trailing silence detection
        const mr = mediaRecorderRef.current;
        if (!mr || mr.state !== 'recording') return;

        const vad = vadStateRef.current;
        if (rms >= 0.022) {
          vad.speechFrames += 1;
          vad.lastVoiceAt = now;
          if (vad.speechFrames >= 2 && !vad.hasSpeech) {
            vad.hasSpeech = true;
            vad.speechStartedAt = now;
          }
        }

        const elapsed = now - vad.recordingStartedAt;
        const silenceMs = now - vad.lastVoiceAt;
        const endOfUtterance = vad.hasSpeech && silenceMs >= 720 && elapsed >= 900;
        const maxUtterance = vad.hasSpeech && elapsed >= 9500;
        const silentRotate = !vad.hasSpeech && elapsed >= 6000;

        if (endOfUtterance || maxUtterance) {
          discardOnStopRef.current = false;
          mr.stop();
        } else if (silentRotate) {
          // Rotate silent buffer cleanly so header chunk stays fresh
          discardOnStopRef.current = true;
          mr.onstop = () => {
            if (mediaRecorderRef.current === mr) {
              mediaRecorderRef.current = null;
              recorderModeRef.current = 'none';
            }
            if (mountedRef.current && !resolvedRef.current && !isSpeakingRef.current && !isPreparingRef.current) {
              startRecorderCycle(false);
            }
          };
          mr.stop();
        }
      }, 60);

      if (!isSpeakingRef.current && !isPreparingRef.current && !resolvedRef.current) {
        startRecorderCycle(false);
      }
    } catch {
      setMicNote('Allow microphone permission so CareConnect can hear your voice.');
    }
  }, [startRecorderCycle, startSpeechRecFallback]);

  const playSpokenMessage = useCallback(
    async (
      text: string,
      lang: VoiceLanguage,
      useLoudspeaker: boolean,
      listenAfter = true,
      turnToken?: number,
    ) => {
      if (!text.trim()) {
        isPreparingRef.current = false;
        setIsPreparing(false);
        if (listenAfter && !resolvedRef.current) startListeningCycleRef.current();
        return;
      }
      if (turnToken !== undefined && turnToken !== interactionTokenRef.current) return;

      cancelActiveRecorder();
      isSpeakingRef.current = true;
      vadStateRef.current.bargeFrames = 0;
      ttsStartedAtRef.current = Date.now();
      speechService.setPreferredVoice(settings.preferredVoice);

      const res = await speechService.speakHumanVoice({
        text,
        englishFallbackText: reminder?.messageEn,
        language: lang,
        speed: settings.speakingSpeed,
        loudspeaker: useLoudspeaker,
        onStart: () => {
          if (mountedRef.current) {
            isSpeakingRef.current = true;
            ttsStartedAtRef.current = Date.now();
            setIsSpeaking(true);
          }
        },
        onEnd: () => {
          aiSpeechEndedAtRef.current = Date.now();
          isSpeakingRef.current = false;
          if (mountedRef.current) {
            setIsSpeaking(false);
            if (listenAfter && !resolvedRef.current) {
              listenRestartTimerRef.current = window.setTimeout(
                () => startListeningCycleRef.current(),
                320,
              );
            }
          }
        },
      });

      if (!res.supported && mountedRef.current) {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        if (listenAfter && !resolvedRef.current) {
          listenRestartTimerRef.current = window.setTimeout(
            () => startListeningCycleRef.current(),
            200,
          );
        }
      }
    },
    [
      cancelActiveRecorder,
      reminder?.messageEn,
      settings.preferredVoice,
      settings.speakingSpeed,
    ],
  );

  const handleVoiceInput = useCallback(
    async (spoken: string) => {
      const clean = spoken.trim();
      if (!clean || !reminder) {
        isPreparingRef.current = false;
        if (mountedRef.current) setIsPreparing(false);
        return;
      }

      const myToken = ++interactionTokenRef.current;
      cancelActiveRecorder();
      setMicNote(null);
      const nextHistory: VoiceTurn[] = [...historyRef.current, { role: 'user', text: clean }];
      setHistory(nextHistory);
      isPreparingRef.current = true;
      setIsPreparing(true);

      let aiReply = '';
      let stopAfter = false;
      try {
        const groqOk = await ensureGroqReady();
        if (groqOk) {
          const res = await generateHumanSpokenMessage({
            reminder,
            callerName,
            language: activeLangRef.current,
            history: nextHistory,
            userSaid: clean,
            isOpening: false,
          });
          if (myToken !== interactionTokenRef.current) return;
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
            resolvedRef.current = true;
            setConversationResolved(true);
          }
        }
      } catch {
        // Fallback below guarantees audible reply even if network stalls
      }

      if (!mountedRef.current || myToken !== interactionTokenRef.current) return;
      if (!aiReply) {
        const fb = buildFallbackReply(clean, callerName, activeLangRef.current);
        aiReply = fb.reply;
        if (fb.needsFollowUp) {
          setConfirmedDone(false);
          setNeedsFollowUp(true);
        } else if (fb.confirmedDone) {
          setConfirmedDone(true);
          setNeedsFollowUp(false);
        }
      }

      isPreparingRef.current = false;
      setIsPreparing(false);
      setSpokenMessage(aiReply);
      setHistory((prev) => [...prev, { role: 'assistant', text: aiReply }]);
      await playSpokenMessage(
        aiReply,
        activeLangRef.current,
        loudspeakerRef.current,
        !stopAfter,
        myToken,
      );
    },
    [callerName, cancelActiveRecorder, ensureGroqReady, playSpokenMessage, reminder],
  );

  handleVoiceInputRef.current = handleVoiceInput;

  // Ticking call timer
  useEffect(() => {
    const timer = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Automatically activate microphone + AI voice when call begins
  useEffect(() => {
    mountedRef.current = true;
    if (openingTriggeredRef.current) {
      return () => {
        mountedRef.current = false;
        teardownMicSession();
        speechService.stop();
      };
    }
    openingTriggeredRef.current = true;

    void initContinuousMicSession();

    const startHumanVoice = async () => {
      if (!reminder) return;
      const myToken = ++interactionTokenRef.current;
      isPreparingRef.current = true;
      setIsPreparing(true);
      let messageToSpeak = fallbackMessage;

      try {
        const groqOk = await ensureGroqReady();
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

      if (!mountedRef.current || myToken !== interactionTokenRef.current) return;
      isPreparingRef.current = false;
      setIsPreparing(false);
      setSpokenMessage(messageToSpeak);
      setHistory(messageToSpeak ? [{ role: 'assistant', text: messageToSpeak }] : []);
      await playSpokenMessage(
        messageToSpeak,
        activeCallLanguage,
        loudspeakerRef.current,
        true,
        myToken,
      );
    };

    void startHumanVoice();

    return () => {
      mountedRef.current = false;
      teardownMicSession();
      speechService.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLanguageChange = async (nextLang: VoiceLanguage) => {
    setActiveCallLanguage(nextLang);
    if (!reminder) return;

    const myToken = ++interactionTokenRef.current;
    cancelActiveRecorder();
    isPreparingRef.current = true;
    setIsPreparing(true);
    let nextText = await translateTextWithGroq({
      text: spokenMessage || reminder.messageEn,
      targetLanguage: nextLang,
    });
    if (!mountedRef.current || myToken !== interactionTokenRef.current) return;
    isPreparingRef.current = false;
    setIsPreparing(false);

    if (!nextText) {
      nextText = getCategoryMeta(reminder.category).buildMessageByLang(
        nextLang,
        reminder.memberName.split(' ')[0] || 'Loved One',
      );
    }

    setSpokenMessage(nextText);
    setHistory((prev) => [...prev, { role: 'assistant', text: nextText }]);
    await playSpokenMessage(nextText, nextLang, loudspeaker, !conversationResolved, myToken);
  };

  const handleToggleOutputMode = () => {
    const next = !loudspeaker;
    setLoudspeaker(next);
    loudspeakerRef.current = next;
    void speechService.setEarpieceMode(!next);
    if (isSpeaking && !speechService.isPlayingDirectAudio()) {
      const myToken = ++interactionTokenRef.current;
      void playSpokenMessage(spokenMessage, activeCallLanguage, next, !conversationResolved, myToken);
    }
  };

  const handleEndCall = () => {
    interactionTokenRef.current += 1;
    isPreparingRef.current = false;
    isSpeakingRef.current = false;
    teardownMicSession();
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
  const orbScale = isListening ? 1 + micLevel * 0.34 : isSpeaking ? 1.08 : 1;

  return (
    <div className="min-h-screen bg-light-primary text-light-on-primary font-body">
      <main className="min-h-screen w-full max-w-[390px] mx-auto flex flex-col justify-between px-page-margin py-gutter-xl">
        {/* Top Status & 5-Language Selector */}
        <header className="flex items-center justify-between gap-gutter-sm">
          <div className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-on-primary/15 text-light-on-primary">
            <span className="w-2.5 h-2.5 rounded-full bg-success animate-pulse" aria-hidden="true" />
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

        {/* Live Two-Way Phone Call & Reactive Voice Orb */}
        <section className="flex flex-col items-center text-center gap-gutter-lg my-auto">
          <div className="relative flex items-center justify-center w-44 h-44">
            <div
              className={`absolute inset-0 rounded-full bg-light-on-primary/15 transition-transform duration-150 ${
                isSpeaking || isPreparing ? 'animate-pulse' : ''
              }`}
              style={{ transform: `scale(${orbScale})` }}
              aria-hidden="true"
            />
            <div
              className="absolute inset-3 rounded-full bg-light-on-primary/20 transition-transform duration-150"
              style={{ transform: `scale(${1 + (isListening ? micLevel * 0.18 : 0)})` }}
              aria-hidden="true"
            />
            <Avatar
              src={callerAvatar}
              name={callerName}
              className="relative w-28 h-28 rounded-full border-4 border-light-on-primary/90 shadow-xl"
            />
          </div>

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
                  : isSpeaking
                    ? loudspeaker
                      ? 'volume_up'
                      : 'phone_in_talk'
                    : isListening
                      ? 'graphic_eq'
                      : 'call'}
              </span>
              <span>
                {isPreparing
                  ? history.length > 0
                    ? 'Thinking...'
                    : 'Connecting...'
                  : isSpeaking
                    ? loudspeaker
                      ? 'Speaking (Speaker) — Speak anytime'
                      : 'Speaking (Earpiece) — Speak anytime'
                    : isListening
                      ? confirmedDone
                        ? 'Confirmed ✓ • Listening...'
                        : 'Listening... Speak anytime'
                      : conversationResolved
                        ? 'Call Finished — Tap End Call'
                        : 'Call Connected'}
              </span>
            </span>
          </div>

          {/* Live Voice Waveform */}
          <div
            className="flex items-center justify-center gap-gutter-xs h-12 px-gutter-md"
            aria-label={isSpeaking || isListening ? 'Voice active' : 'Voice ready'}
          >
            <span
              className={`w-2 h-6 rounded-full bg-light-on-primary/80 ${
                isSpeaking || isListening ? 'wave-bar' : 'wave-bar-idle'
              }`}
            />
            <span
              className={`w-2 h-11 rounded-full bg-light-on-primary ${
                isSpeaking || isListening ? 'wave-bar wave-bar-delay-1' : 'wave-bar-idle'
              }`}
            />
            <span
              className={`w-2 h-8 rounded-full bg-light-on-primary/90 ${
                isSpeaking || isListening ? 'wave-bar wave-bar-delay-2' : 'wave-bar-idle'
              }`}
            />
            <span
              className={`w-2 h-12 rounded-full bg-light-on-primary ${
                isSpeaking || isListening ? 'wave-bar wave-bar-delay-3' : 'wave-bar-idle'
              }`}
            />
            <span
              className={`w-2 h-8 rounded-full bg-light-on-primary/85 ${
                isSpeaking || isListening ? 'wave-bar wave-bar-delay-1' : 'wave-bar-idle'
              }`}
            />
            <span
              className={`w-2 h-11 rounded-full bg-light-on-primary ${
                isSpeaking || isListening ? 'wave-bar wave-bar-delay-2' : 'wave-bar-idle'
              }`}
            />
            <span
              className={`w-2 h-6 rounded-full bg-light-on-primary/80 ${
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

        {/* Bottom Phone Call Controls Only: Earpiece/Speaker + End Call */}
        <footer className="flex items-center justify-center gap-gutter-lg pb-gutter-sm">
          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              onClick={handleToggleOutputMode}
              className={`w-16 h-16 rounded-full flex items-center justify-center shadow-lg active:scale-95 transition-transform ${
                loudspeaker
                  ? 'bg-light-surface-container-lowest text-light-primary'
                  : 'bg-light-on-primary/20 text-light-on-primary border border-light-on-primary/40'
              }`}
              aria-label={loudspeaker ? 'Loudspeaker On' : 'Phone Earpiece Mode'}
            >
              <span
                className="material-symbols-outlined text-[28px]"
                style={loudspeaker ? { fontVariationSettings: "'FILL' 1" } : undefined}
                aria-hidden="true"
              >
                {loudspeaker ? 'volume_up' : 'phone_in_talk'}
              </span>
            </button>
            <span className="font-label text-label-sm text-light-on-primary/90">
              {loudspeaker ? 'Speaker' : 'Earpiece'}
            </span>
          </div>

          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              onClick={handleEndCall}
              aria-label="End Call"
              className="w-20 h-16 rounded-full bg-call-decline text-on-call-decline shadow-xl flex items-center justify-center hover:opacity-95 active:scale-95 transition-transform duration-state-change ease-state-change"
            >
              <span
                className="material-symbols-outlined text-[30px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
                aria-hidden="true"
              >
                call_end
              </span>
            </button>
            <span className="font-label text-label-sm text-light-on-primary/90">End Call</span>
          </div>
        </footer>
      </main>
    </div>
  );
};
